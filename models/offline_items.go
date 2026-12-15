package models

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
)

// Shared by resource adapters with their own revision indexes. The original
// notes receipt table stays intact so its existing operation IDs remain valid.
const offlineItemReceipts = `CREATE TABLE IF NOT EXISTS md_offline_item_receipts(
    member_id INTEGER NOT NULL REFERENCES md_members(member_id) ON DELETE CASCADE,
    entity TEXT NOT NULL,op_id TEXT NOT NULL,digest BLOB NOT NULL,
    resource_id INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(member_id,entity,op_id)) WITHOUT ROWID`

type offlineItemMutation interface {
	apply(context.Context, *sql.Tx, int64) (int64, int64, error)
}

type offlineItemReceipt struct {
	ID       int64
	Version  int64
	Replayed bool
}

func applyOfflineItem(ctx context.Context, member int64, entity, opID string, op offlineItemMutation) (offlineItemReceipt, error) {
	var r offlineItemReceipt
	payload, err := json.Marshal(op)
	if err != nil {
		return r, err
	}
	digest := sha256.Sum256(payload)
	tx, err := DB.BeginTx(ctx, nil)
	if err != nil {
		return r, err
	}
	defer tx.Rollback()
	// Take the SQLite writer lock first. A second delivery observes either
	// the completed receipt or no changes at all, even under concurrent retries.
	claim, err := tx.ExecContext(ctx, `INSERT INTO md_offline_item_receipts(member_id,entity,op_id,digest)
        VALUES(?,?,?,?) ON CONFLICT(member_id,entity,op_id) DO NOTHING`, member, entity, opID, digest[:])
	if err != nil {
		return r, err
	}
	n, err := claim.RowsAffected()
	if err != nil {
		return r, err
	}
	if n == 0 {
		err = tx.QueryRowContext(ctx, `SELECT resource_id,version FROM md_offline_item_receipts
            WHERE member_id=? AND entity=? AND op_id=? AND digest=?`, member, entity, opID, digest[:]).Scan(&r.ID, &r.Version)
		if errors.Is(err, sql.ErrNoRows) {
			return r, ErrOfflineOpID
		}
		r.Replayed = true
		return r, err
	}
	r.ID, r.Version, err = op.apply(ctx, tx, member)
	if err != nil {
		return r, err
	}
	if r.ID < 1 || r.Version < 1 {
		return r, errors.New("missing offline item revision")
	}
	result, err := tx.ExecContext(ctx, `UPDATE md_offline_item_receipts SET resource_id=?,version=? WHERE member_id=? AND entity=? AND op_id=?`,
		r.ID, r.Version, member, entity, opID)
	if err != nil {
		return r, err
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return r, errors.New("offline item receipt not saved")
	}
	return r, tx.Commit()
}
