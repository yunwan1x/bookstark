package models

func retireWebsiteNavigation() error {
	tx, err := DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.Exec(`UPDATE md_members SET default_home = 'home' WHERE default_home = 'nav'`); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM md_settings WHERE key = 'nav_max_items'`); err != nil {
		return err
	}

	var hasVisibility bool
	if err := tx.QueryRow(`SELECT EXISTS (SELECT 1 FROM pragma_table_info('md_bookmark') WHERE name = 'nav_visible')`).Scan(&hasVisibility); err != nil {
		return err
	}
	if hasVisibility {
		if _, err := tx.Exec(`ALTER TABLE md_bookmark DROP COLUMN nav_visible`); err != nil {
			return err
		}
	}

	return tx.Commit()
}
