use crate::config::reveal_or_plain;
use crate::error::{EngineError, Result};
use crate::net::{BookStarkTcp, CancelToken, DataSource, MAX_BROWSER_DOWNLOAD};
use crate::util::{join_path, now_unix_millis, parent_path, random_bytes, unix_secs_to_iso};
use aes::Aes128;
use cmac::{Cmac, Mac as CmacMac};
use hmac::{Hmac, Mac};
use md5::Md5;
use sha2::Sha256;
use std::collections::BTreeMap;

use super::Item;

type HmacMd5 = Hmac<Md5>;
type HmacSha256 = Hmac<Sha256>;
type Aes128Cmac = Cmac<Aes128>;

// SMB2 Commands
const SMB2_NEGOTIATE: u16 = 0x0000;
const SMB2_SESSION_SETUP: u16 = 0x0001;
const SMB2_LOGOFF: u16 = 0x0002;
const SMB2_TREE_CONNECT: u16 = 0x0003;
const SMB2_TREE_DISCONNECT: u16 = 0x0004;
const SMB2_CREATE: u16 = 0x0005;
const SMB2_CLOSE: u16 = 0x0006;
const SMB2_READ: u16 = 0x0008;
const SMB2_WRITE: u16 = 0x0009;
const SMB2_QUERY_DIRECTORY: u16 = 0x000E;
const SMB2_SET_INFO: u16 = 0x0011;

// NTSTATUS
const STATUS_SUCCESS: u32 = 0x0000_0000;
const STATUS_MORE_PROCESSING_REQUIRED: u32 = 0xC000_0016;
const STATUS_NO_MORE_FILES: u32 = 0x8000_0006;
const STATUS_NO_SUCH_FILE: u32 = 0xC000_000F;
const STATUS_END_OF_FILE: u32 = 0xC000_0011;
const STATUS_OBJECT_NAME_NOT_FOUND: u32 = 0xC000_0034;
const STATUS_OBJECT_PATH_NOT_FOUND: u32 = 0xC000_003A;
const STATUS_OBJECT_NAME_COLLISION: u32 = 0xC000_0035;
const STATUS_LOGON_FAILURE: u32 = 0xC000_006D;
const STATUS_ACCESS_DENIED: u32 = 0xC000_0022;

const SMB2_FLAGS_SIGNED: u32 = 0x0000_0008;
const FILE_ATTRIBUTE_DIRECTORY: u32 = 0x0000_0010;
const FILE_ATTRIBUTE_NORMAL: u32 = 0x0000_0080;

pub struct SmbBackend {
    remote_name: String,
    tcp: BookStarkTcp,
    msg_id: u64,
    session_id: u64,
    tree_id: u32,
    dialect: u16,
    signing_required: bool,
    signing_key: [u8; 16],
    root_subpath: String,
}

impl SmbBackend {
    pub async fn connect(
        remote_name: String,
        values: &BTreeMap<String, String>,
        cancel: &CancelToken,
    ) -> Result<Self> {
        let host = values
            .get("host")
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("SMB 缺少主机地址"))?;
        let port: u16 = values
            .get("port")
            .and_then(|s| s.trim().parse().ok())
            .unwrap_or(445);
        let user = values.get("user").map(|s| s.trim()).unwrap_or("");
        let pass = values
            .get("pass")
            .map(|s| reveal_or_plain(s))
            .unwrap_or_default();
        let domain = values.get("domain").map(|s| s.trim()).unwrap_or("");
        let root = values
            .get("bookstark_root")
            .map(|s| s.trim_matches('/'))
            .unwrap_or("");
        if root.is_empty() {
            return Err(EngineError::public(
                "SMB 连接需要填写共享名（例如 share 或 share/path）",
            ));
        }
        let (share, root_subpath) = match root.split_once('/') {
            Some((s, rest)) => (s.to_string(), rest.trim_matches('/').to_string()),
            None => (root.to_string(), String::new()),
        };

        let tcp = BookStarkTcp::connect(host, port, cancel).await?;
        let mut smb = Self {
            remote_name,
            tcp,
            msg_id: 0,
            session_id: 0,
            tree_id: 0,
            dialect: 0x0210,
            signing_required: false,
            signing_key: [0u8; 16],
            root_subpath,
        };

        smb.negotiate(cancel).await?;
        smb.session_setup(user, &pass, domain, cancel).await?;
        smb.tree_connect(host, &share, cancel).await?;
        Ok(smb)
    }

    fn smb_path(&self, rel: &str) -> String {
        let combined = join_path(&self.root_subpath, rel);
        combined.replace('/', "\\")
    }

    async fn exchange(
        &mut self,
        cmd: u16,
        body: &[u8],
        sign: bool,
        cancel: &CancelToken,
    ) -> Result<(u32, u64, u32, Vec<u8>)> {
        let msg_id = self.msg_id;
        self.msg_id += 1;

        let mut pkt = vec![0u8; 64 + body.len()];
        pkt[0..4].copy_from_slice(b"\xfeSMB");
        pkt[4..6].copy_from_slice(&64u16.to_le_bytes()); // StructureSize
        pkt[6..8].copy_from_slice(&1u16.to_le_bytes()); // CreditCharge
        pkt[12..14].copy_from_slice(&cmd.to_le_bytes());
        pkt[14..16].copy_from_slice(&31u16.to_le_bytes()); // CreditRequest
        if sign && self.signing_required {
            pkt[16..20].copy_from_slice(&SMB2_FLAGS_SIGNED.to_le_bytes());
        }
        pkt[24..32].copy_from_slice(&msg_id.to_le_bytes());
        pkt[36..40].copy_from_slice(&self.tree_id.to_le_bytes());
        pkt[40..48].copy_from_slice(&self.session_id.to_le_bytes());
        pkt[64..].copy_from_slice(body);

        if sign && self.signing_required {
            let sig = self.compute_signature(&pkt);
            pkt[48..64].copy_from_slice(&sig);
        }

        // NetBIOS 4-byte framing
        let len = pkt.len() as u32;
        let mut frame = Vec::with_capacity(4 + pkt.len());
        frame.push(0);
        frame.push(((len >> 16) & 0xff) as u8);
        frame.push(((len >> 8) & 0xff) as u8);
        frame.push((len & 0xff) as u8);
        frame.extend_from_slice(&pkt);
        self.tcp.write_all(&frame, cancel).await?;

        // Read response (loop over STATUS_PENDING = 0x00000103)
        loop {
            let mut hdr = [0u8; 4];
            self.tcp.read_exact(&mut hdr, cancel).await?;
            let rlen = ((hdr[1] as usize) << 16) | ((hdr[2] as usize) << 8) | (hdr[3] as usize);
            if rlen < 64 || rlen > 8 * 1024 * 1024 {
                return Err(EngineError::internal("smb invalid response frame length"));
            }
            let mut resp = vec![0u8; rlen];
            self.tcp.read_exact(&mut resp, cancel).await?;
            if &resp[0..4] != b"\xfeSMB" {
                return Err(EngineError::internal("smb invalid protocol magic"));
            }
            let status = u32::from_le_bytes(resp[8..12].try_into().unwrap());
            if status == 0x0000_0103 {
                continue; // STATUS_PENDING
            }
            let tree_id = u32::from_le_bytes(resp[36..40].try_into().unwrap());
            let sess_id = u64::from_le_bytes(resp[40..48].try_into().unwrap());
            return Ok((status, sess_id, tree_id, resp));
        }
    }

    fn compute_signature(&self, msg: &[u8]) -> [u8; 16] {
        if self.dialect >= 0x0300 {
            let mut mac = <Aes128Cmac as CmacMac>::new_from_slice(&self.signing_key).unwrap();
            mac.update(msg);
            mac.finalize().into_bytes().into()
        } else {
            let mut mac = <HmacSha256 as Mac>::new_from_slice(&self.signing_key).unwrap();
            mac.update(msg);
            let out = mac.finalize().into_bytes();
            out[..16].try_into().unwrap()
        }
    }

    async fn negotiate(&mut self, cancel: &CancelToken) -> Result<()> {
        let guid = random_bytes(16)?;
        let dialects: [u16; 3] = [0x0202, 0x0210, 0x0300];
        let mut body = vec![0u8; 36 + dialects.len() * 2];
        body[0..2].copy_from_slice(&36u16.to_le_bytes()); // StructureSize
        body[2..4].copy_from_slice(&(dialects.len() as u16).to_le_bytes());
        body[4..6].copy_from_slice(&1u16.to_le_bytes()); // SecurityMode: signing enabled
        body[12..28].copy_from_slice(&guid);
        for (i, d) in dialects.iter().enumerate() {
            body[36 + i * 2..38 + i * 2].copy_from_slice(&d.to_le_bytes());
        }
        let (status, _, _, resp) = self.exchange(SMB2_NEGOTIATE, &body, false, cancel).await?;
        check_ntstatus(status)?;
        if resp.len() < 64 + 64 {
            return Err(EngineError::internal("smb negotiate response too short"));
        }
        let sec_mode = u16::from_le_bytes(resp[66..68].try_into().unwrap());
        self.dialect = u16::from_le_bytes(resp[68..70].try_into().unwrap());
        self.signing_required = (sec_mode & 0x02) != 0;
        Ok(())
    }

    async fn session_setup(
        &mut self,
        user: &str,
        pass: &str,
        domain: &str,
        cancel: &CancelToken,
    ) -> Result<()> {
        // Step 1: NTLM Type 1 (Negotiate) wrapped in SPNEGO NegTokenInit
        let ntlm1 = build_ntlm_negotiate();
        let spnego1 = wrap_spnego_init(&ntlm1);
        let body1 = build_session_setup_body(&spnego1);
        let (status1, sess_id, _, resp1) = self
            .exchange(SMB2_SESSION_SETUP, &body1, false, cancel)
            .await?;
        if status1 != STATUS_MORE_PROCESSING_REQUIRED && status1 != STATUS_SUCCESS {
            return Err(ntstatus_error(status1));
        }
        self.session_id = sess_id;
        if status1 == STATUS_SUCCESS {
            return Ok(());
        }

        // Extract Type 2 NTLMSSP challenge from security buffer
        let sec_off = u16::from_le_bytes(resp1[68..70].try_into().unwrap()) as usize;
        let sec_len = u16::from_le_bytes(resp1[70..72].try_into().unwrap()) as usize;
        if sec_off + sec_len > resp1.len() {
            return Err(EngineError::internal("smb invalid security buffer"));
        }
        let sec_buf = &resp1[sec_off..sec_off + sec_len];
        let ntlm2_pos = sec_buf
            .windows(8)
            .position(|w| w == b"NTLMSSP\0")
            .ok_or_else(|| EngineError::internal("smb missing ntlm challenge"))?;
        let ntlm2 = &sec_buf[ntlm2_pos..];
        let (server_challenge, target_info) = parse_ntlm_challenge(ntlm2)?;

        // Step 2: NTLMv2 Type 3 (Authenticate) wrapped in SPNEGO NegTokenResp
        let (ntlm3, session_base_key) =
            build_ntlmv2_authenticate(user, pass, domain, &server_challenge, &target_info)?;
        let spnego3 = wrap_spnego_resp(&ntlm3);
        let body3 = build_session_setup_body(&spnego3);
        let (status3, sess_id3, _, _) = self
            .exchange(SMB2_SESSION_SETUP, &body3, false, cancel)
            .await?;
        if status3 != STATUS_SUCCESS {
            return Err(ntstatus_error(status3));
        }
        self.session_id = sess_id3;

        if self.dialect >= 0x0300 {
            self.signing_key = sp800_108_kdf(&session_base_key, b"SMB2AESCMAC\0", b"SmbSign\0");
        } else {
            self.signing_key = session_base_key;
        }
        Ok(())
    }

    async fn tree_connect(&mut self, host: &str, share: &str, cancel: &CancelToken) -> Result<()> {
        let unc = format!("\\\\{host}\\{share}");
        let unc_utf16 = encode_utf16le(&unc);
        let mut body = Vec::with_capacity(8 + unc_utf16.len());
        body.extend_from_slice(&9u16.to_le_bytes()); // StructureSize
        body.extend_from_slice(&0u16.to_le_bytes()); // Flags
        body.extend_from_slice(&(64u16 + 8).to_le_bytes()); // PathOffset
        body.extend_from_slice(&(unc_utf16.len() as u16).to_le_bytes());
        body.extend_from_slice(&unc_utf16);
        let (status, _, tree_id, _) = self.exchange(SMB2_TREE_CONNECT, &body, true, cancel).await?;
        check_ntstatus(status)?;
        self.tree_id = tree_id;
        Ok(())
    }

    async fn smb_create(
        &mut self,
        path: &str,
        desired_access: u32,
        file_attrs: u32,
        share_access: u32,
        create_disposition: u32,
        create_options: u32,
        cancel: &CancelToken,
    ) -> Result<[u8; 16]> {
        let name_bytes = encode_utf16le(path);
        let mut body = vec![0u8; 56 + name_bytes.len().max(1)];
        body[0..2].copy_from_slice(&57u16.to_le_bytes()); // StructureSize
        body[3] = 0; // RequestedOplockLevel = NONE
        body[4..8].copy_from_slice(&2u32.to_le_bytes()); // ImpersonationLevel = Impersonation
        body[24..28].copy_from_slice(&desired_access.to_le_bytes());
        body[28..32].copy_from_slice(&file_attrs.to_le_bytes());
        body[32..36].copy_from_slice(&share_access.to_le_bytes());
        body[36..40].copy_from_slice(&create_disposition.to_le_bytes());
        body[40..44].copy_from_slice(&create_options.to_le_bytes());
        body[44..46].copy_from_slice(&(64u16 + 56).to_le_bytes()); // NameOffset
        body[46..48].copy_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        if !name_bytes.is_empty() {
            body[56..56 + name_bytes.len()].copy_from_slice(&name_bytes);
        }
        let (status, _, _, resp) = self.exchange(SMB2_CREATE, &body, true, cancel).await?;
        check_ntstatus(status)?;
        if resp.len() < 64 + 80 {
            return Err(EngineError::internal("smb create response too short"));
        }
        let fid: [u8; 16] = resp[64 + 64..64 + 80].try_into().unwrap();
        Ok(fid)
    }

    async fn smb_close(&mut self, fid: [u8; 16], cancel: &CancelToken) {
        let mut body = vec![0u8; 24];
        body[0..2].copy_from_slice(&24u16.to_le_bytes());
        body[8..24].copy_from_slice(&fid);
        let _ = self.exchange(SMB2_CLOSE, &body, true, cancel).await;
    }

    pub async fn list(&mut self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let path = self.smb_path(folder);
        // FILE_LIST_DIRECTORY (0x1) | FILE_READ_ATTRIBUTES (0x80) | SYNCHRONIZE (0x00100000)
        let fid = self
            .smb_create(
                &path,
                0x0010_0081,
                FILE_ATTRIBUTE_DIRECTORY,
                0x07, // R|W|D
                1,    // FILE_OPEN
                0x01, // FILE_DIRECTORY_FILE
                cancel,
            )
            .await?;

        let pattern = encode_utf16le("*");
        let mut items = Vec::new();
        let mut first = true;
        loop {
            let mut body = vec![0u8; 32 + pattern.len()];
            body[0..2].copy_from_slice(&33u16.to_le_bytes()); // StructureSize
            body[2] = 0x25; // FileIdBothDirectoryInformation
            body[3] = if first { 0x01 } else { 0x00 }; // SMB2_RESTART_SCANS on first call
            first = false;
            body[8..24].copy_from_slice(&fid);
            body[24..26].copy_from_slice(&(64u16 + 32).to_le_bytes());
            body[26..28].copy_from_slice(&(pattern.len() as u16).to_le_bytes());
            body[28..32].copy_from_slice(&65536u32.to_le_bytes()); // OutputBufferLength
            body[32..32 + pattern.len()].copy_from_slice(&pattern);

            let (status, _, _, resp) = self
                .exchange(SMB2_QUERY_DIRECTORY, &body, true, cancel)
                .await?;
            if status == STATUS_NO_MORE_FILES {
                break;
            }
            if status != STATUS_SUCCESS {
                self.smb_close(fid, cancel).await;
                return Err(ntstatus_error(status));
            }
            let out_off = u16::from_le_bytes(resp[66..68].try_into().unwrap()) as usize;
            let out_len = u32::from_le_bytes(resp[68..72].try_into().unwrap()) as usize;
            if out_len == 0 || out_off + out_len > resp.len() {
                break;
            }
            let buf = &resp[out_off..out_off + out_len];
            let mut pos = 0usize;
            loop {
                if pos + 104 > buf.len() {
                    break;
                }
                let next_off = u32::from_le_bytes(buf[pos..pos + 4].try_into().unwrap()) as usize;
                let last_write = u64::from_le_bytes(buf[pos + 24..pos + 32].try_into().unwrap());
                let eof_size = i64::from_le_bytes(buf[pos + 40..pos + 48].try_into().unwrap());
                let attrs = u32::from_le_bytes(buf[pos + 56..pos + 60].try_into().unwrap());
                let name_len = u32::from_le_bytes(buf[pos + 60..pos + 64].try_into().unwrap()) as usize;
                if pos + 104 + name_len <= buf.len() {
                    let name = decode_utf16le(&buf[pos + 104..pos + 104 + name_len]);
                    if name != "." && name != ".." && !name.is_empty() {
                        let is_dir = (attrs & FILE_ATTRIBUTE_DIRECTORY) != 0;
                        items.push(Item {
                            path: join_path(folder, &name),
                            name,
                            remote: self.remote_name.clone(),
                            size: if is_dir { -1 } else { eof_size },
                            dir: is_dir,
                            time: filetime_to_iso(last_write),
                        });
                    }
                }
                if next_off == 0 {
                    break;
                }
                pos += next_off;
            }
        }
        self.smb_close(fid, cancel).await;
        Ok(items)
    }

    pub async fn exists(&mut self, path: &str, cancel: &CancelToken) -> Result<bool> {
        let p = self.smb_path(path);
        match self
            .smb_create(&p, 0x0000_0080, FILE_ATTRIBUTE_NORMAL, 0x07, 1, 0, cancel)
            .await
        {
            Ok(fid) => {
                self.smb_close(fid, cancel).await;
                Ok(true)
            }
            Err(EngineError::NotFound) => Ok(false),
            Err(e) => Err(e),
        }
    }

    pub async fn mkdir(&mut self, folder: &str, cancel: &CancelToken) -> Result<()> {
        let parts: Vec<&str> = folder.split('/').filter(|s| !s.is_empty()).collect();
        let mut acc = String::new();
        for part in parts {
            acc = join_path(&acc, part);
            let p = self.smb_path(&acc);
            match self
                .smb_create(
                    &p,
                    0x0010_0081,
                    FILE_ATTRIBUTE_DIRECTORY,
                    0x07,
                    2,    // FILE_CREATE
                    0x01, // FILE_DIRECTORY_FILE
                    cancel,
                )
                .await
            {
                Ok(fid) => self.smb_close(fid, cancel).await,
                Err(EngineError::Public(ref m)) if m == "目标文件已存在" => continue,
                Err(e) => return Err(e),
            }
        }
        Ok(())
    }

    pub async fn upload(&mut self, path: &str, source: &mut DataSource, cancel: &CancelToken) -> Result<()> {
        let parent = parent_path(path);
        if !parent.is_empty() {
            self.mkdir(parent, cancel).await?;
        }
        if self.exists(path, cancel).await? {
            return Err(EngineError::public("目标文件已存在"));
        }
        let p = self.smb_path(path);
        // FILE_WRITE_DATA (0x2) | FILE_READ_ATTRIBUTES (0x80) | SYNCHRONIZE (0x00100000)
        let fid = self
            .smb_create(
                &p,
                0x0010_0082,
                FILE_ATTRIBUTE_NORMAL,
                0x01,
                2,    // FILE_CREATE
                0x40, // FILE_NON_DIRECTORY_FILE
                cancel,
            )
            .await?;

        source.reset();
        let mut offset = 0u64;
        loop {
            let chunk = source.read_chunk(60 * 1024, cancel).await?;
            if chunk.is_empty() {
                break;
            }
            let mut body = vec![0u8; 48 + chunk.len()];
            body[0..2].copy_from_slice(&49u16.to_le_bytes()); // StructureSize
            body[2..4].copy_from_slice(&(64u16 + 48).to_le_bytes()); // DataOffset
            body[4..8].copy_from_slice(&(chunk.len() as u32).to_le_bytes());
            body[8..16].copy_from_slice(&offset.to_le_bytes());
            body[16..32].copy_from_slice(&fid);
            body[48..48 + chunk.len()].copy_from_slice(&chunk);

            let (status, _, _, _) = self.exchange(SMB2_WRITE, &body, true, cancel).await?;
            if status != STATUS_SUCCESS {
                self.smb_close(fid, cancel).await;
                return Err(ntstatus_error(status));
            }
            offset += chunk.len() as u64;
        }
        self.smb_close(fid, cancel).await;
        Ok(())
    }

    pub async fn download(&mut self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let p = self.smb_path(path);
        let fid = self
            .smb_create(
                &p,
                0x0012_0089, // FILE_GENERIC_READ
                FILE_ATTRIBUTE_NORMAL,
                0x07,
                1,    // FILE_OPEN
                0x40, // FILE_NON_DIRECTORY_FILE
                cancel,
            )
            .await?;

        let mut out = Vec::new();
        let mut offset = 0u64;
        loop {
            let mut body = vec![0u8; 49];
            body[0..2].copy_from_slice(&49u16.to_le_bytes());
            body[4..8].copy_from_slice(&(60 * 1024u32).to_le_bytes()); // Length
            body[8..16].copy_from_slice(&offset.to_le_bytes());
            body[16..32].copy_from_slice(&fid);

            let (status, _, _, resp) = self.exchange(SMB2_READ, &body, true, cancel).await?;
            if status == STATUS_END_OF_FILE {
                break;
            }
            if status != STATUS_SUCCESS {
                self.smb_close(fid, cancel).await;
                return Err(ntstatus_error(status));
            }
            let data_off = resp[66] as usize;
            let data_len = u32::from_le_bytes(resp[68..72].try_into().unwrap()) as usize;
            if data_len == 0 || data_off + data_len > resp.len() {
                break;
            }
            if out.len() + data_len > MAX_BROWSER_DOWNLOAD {
                self.smb_close(fid, cancel).await;
                return Err(EngineError::public("浏览器单次下载限 128 MiB"));
            }
            out.extend_from_slice(&resp[data_off..data_off + data_len]);
            offset += data_len as u64;
        }
        self.smb_close(fid, cancel).await;
        Ok(out)
    }

    pub async fn remove(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        self.delete_with_opts(path, FILE_ATTRIBUTE_NORMAL, 0, cancel).await
    }

    pub async fn remove_dir(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        // FILE_DIRECTORY_FILE = 0x0000_0001
        self.delete_with_opts(path, FILE_ATTRIBUTE_DIRECTORY, 0x0000_0001, cancel)
            .await
    }

    async fn delete_with_opts(
        &mut self,
        path: &str,
        attrs: u32,
        create_opts: u32,
        cancel: &CancelToken,
    ) -> Result<()> {
        let p = self.smb_path(path);
        // DELETE (0x00010000) | SYNCHRONIZE (0x00100000)
        let fid = self
            .smb_create(&p, 0x0011_0000, attrs, 0x07, 1, create_opts, cancel)
            .await?;

        let mut body = vec![0u8; 33];
        body[0..2].copy_from_slice(&33u16.to_le_bytes());
        body[2] = 0x01; // SMB2_0_INFO_FILE
        body[3] = 13; // FileDispositionInformation
        body[4..8].copy_from_slice(&1u32.to_le_bytes()); // BufferLength
        body[8..10].copy_from_slice(&(64u16 + 32).to_le_bytes()); // BufferOffset
        body[16..32].copy_from_slice(&fid);
        body[32] = 1; // DeletePending = true

        let (status, _, _, _) = self.exchange(SMB2_SET_INFO, &body, true, cancel).await?;
        self.smb_close(fid, cancel).await;
        check_ntstatus(status)
    }

    pub async fn rename_path(
        &mut self,
        old_path: &str,
        new_path: &str,
        dir: bool,
        cancel: &CancelToken,
    ) -> Result<()> {
        let old_p = self.smb_path(old_path);
        let new_p = self.smb_path(new_path);
        let (attrs, create_opts) = if dir {
            (FILE_ATTRIBUTE_DIRECTORY, 0x0000_0001)
        } else {
            (FILE_ATTRIBUTE_NORMAL, 0)
        };
        let fid = self
            .smb_create(&old_p, 0x0011_0000, attrs, 0x07, 1, create_opts, cancel)
            .await?;

        let name_utf16 = encode_utf16le(&new_p);
        let info_len = 20 + name_utf16.len();
        let mut body = vec![0u8; 32 + info_len];
        body[0..2].copy_from_slice(&33u16.to_le_bytes());
        body[2] = 0x01; // SMB2_0_INFO_FILE
        body[3] = 10; // FileRenameInformation
        body[4..8].copy_from_slice(&(info_len as u32).to_le_bytes());
        body[8..10].copy_from_slice(&(64u16 + 32).to_le_bytes());
        body[16..32].copy_from_slice(&fid);
        // FILE_RENAME_INFORMATION_TYPE_2:
        // ReplaceIfExists (1B = 0), Reserved (7B = 0), RootDirectory (8B = 0), FileNameLength (4B), FileName
        body[32 + 16..32 + 20].copy_from_slice(&(name_utf16.len() as u32).to_le_bytes());
        body[32 + 20..].copy_from_slice(&name_utf16);

        let (status, _, _, _) = self.exchange(SMB2_SET_INFO, &body, true, cancel).await?;
        self.smb_close(fid, cancel).await;
        check_ntstatus(status)
    }

    pub async fn shutdown(&mut self, cancel: &CancelToken) {
        if self.tree_id != 0 {
            let mut td = vec![0u8; 4];
            td[0..2].copy_from_slice(&4u16.to_le_bytes());
            let _ = self.exchange(SMB2_TREE_DISCONNECT, &td, true, cancel).await;
            self.tree_id = 0;
        }
        if self.session_id != 0 {
            let mut lo = vec![0u8; 4];
            lo[0..2].copy_from_slice(&4u16.to_le_bytes());
            let _ = self.exchange(SMB2_LOGOFF, &lo, true, cancel).await;
            self.session_id = 0;
        }
        self.tcp.close();
    }
}

fn check_ntstatus(status: u32) -> Result<()> {
    if status == STATUS_SUCCESS {
        Ok(())
    } else {
        Err(ntstatus_error(status))
    }
}

fn ntstatus_error(status: u32) -> EngineError {
    match status {
        STATUS_NO_SUCH_FILE | STATUS_OBJECT_NAME_NOT_FOUND | STATUS_OBJECT_PATH_NOT_FOUND => EngineError::NotFound,
        STATUS_OBJECT_NAME_COLLISION => EngineError::public("目标文件已存在"),
        STATUS_LOGON_FAILURE => EngineError::internal("401 logon_failure"),
        STATUS_ACCESS_DENIED => EngineError::internal("403 access denied"),
        _ => EngineError::internal(format!("smb ntstatus 0x{status:08x}")),
    }
}

fn encode_utf16le(s: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(s.len() * 2);
    for u in s.encode_utf16() {
        out.extend_from_slice(&u.to_le_bytes());
    }
    out
}

fn decode_utf16le(b: &[u8]) -> String {
    let units: Vec<u16> = b
        .chunks_exact(2)
        .map(|c| u16::from_le_bytes([c[0], c[1]]))
        .collect();
    String::from_utf16_lossy(&units)
}

fn unix_ms_to_filetime(ms: i64) -> u64 {
    // 100-ns intervals since 1601-01-01
    ((ms as u64) + 11_644_473_600_000u64) * 10_000
}

fn filetime_to_iso(ft: u64) -> String {
    const EPOCH_DIFF: u64 = 116_444_736_000_000_000;
    if ft <= EPOCH_DIFF {
        return String::new();
    }
    let secs = ((ft - EPOCH_DIFF) / 10_000_000) as i64;
    unix_secs_to_iso(secs)
}

fn build_session_setup_body(sec_blob: &[u8]) -> Vec<u8> {
    let mut body = vec![0u8; 24 + sec_blob.len()];
    body[0..2].copy_from_slice(&25u16.to_le_bytes()); // StructureSize
    body[3] = 0x01; // SecurityMode: signing enabled
    body[12..14].copy_from_slice(&(64u16 + 24).to_le_bytes()); // SecurityBufferOffset
    body[14..16].copy_from_slice(&(sec_blob.len() as u16).to_le_bytes());
    body[24..24 + sec_blob.len()].copy_from_slice(sec_blob);
    body
}

/* ---------- Minimal SPNEGO ASN.1 wrappers for NTLMSSP ---------- */

fn der_len(len: usize) -> Vec<u8> {
    if len < 0x80 {
        vec![len as u8]
    } else if len <= 0xff {
        vec![0x81, len as u8]
    } else {
        vec![0x82, (len >> 8) as u8, (len & 0xff) as u8]
    }
}

fn der_tlv(tag: u8, val: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(4 + val.len());
    out.push(tag);
    out.extend_from_slice(&der_len(val.len()));
    out.extend_from_slice(val);
    out
}

fn wrap_spnego_init(ntlm: &[u8]) -> Vec<u8> {
    // SPNEGO OID 1.3.6.1.5.5.2
    let spnego_oid = der_tlv(0x06, &[0x2b, 0x06, 0x01, 0x05, 0x05, 0x02]);
    // NTLMSSP OID 1.3.6.1.4.1.311.2.2.10
    let ntlm_oid = der_tlv(0x06, &[0x2b, 0x06, 0x01, 0x04, 0x01, 0x82, 0x37, 0x02, 0x02, 0x0a]);
    let mech_types = der_tlv(0xa0, &der_tlv(0x30, &ntlm_oid));
    let mech_token = der_tlv(0xa2, &der_tlv(0x04, ntlm));
    let mut seq = Vec::new();
    seq.extend_from_slice(&mech_types);
    seq.extend_from_slice(&mech_token);
    let neg_init = der_tlv(0xa0, &der_tlv(0x30, &seq));
    let mut app = Vec::new();
    app.extend_from_slice(&spnego_oid);
    app.extend_from_slice(&neg_init);
    der_tlv(0x60, &app)
}

fn wrap_spnego_resp(ntlm: &[u8]) -> Vec<u8> {
    let resp_tok = der_tlv(0xa2, &der_tlv(0x04, ntlm));
    der_tlv(0xa1, &der_tlv(0x30, &resp_tok))
}

/* ---------- NTLMv2 (MS-NLMP) + pure Rust MD4 (RFC 1320) ---------- */

const NTLM_FLAGS: u32 =
    0x0000_0001 // NEGOTIATE_UNICODE
  | 0x0000_0004 // REQUEST_TARGET
  | 0x0000_0200 // NEGOTIATE_NTLM
  | 0x0000_8000 // NEGOTIATE_ALWAYS_SIGN
  | 0x0008_0000 // NEGOTIATE_EXTENDED_SESSIONSECURITY
  | 0x0080_0000 // NEGOTIATE_TARGET_INFO
  | 0x2000_0000 // NEGOTIATE_128
  | 0x8000_0000; // NEGOTIATE_56

fn build_ntlm_negotiate() -> Vec<u8> {
    let mut out = vec![0u8; 32];
    out[0..8].copy_from_slice(b"NTLMSSP\0");
    out[8..12].copy_from_slice(&1u32.to_le_bytes());
    out[12..16].copy_from_slice(&NTLM_FLAGS.to_le_bytes());
    out
}

fn parse_ntlm_challenge(msg: &[u8]) -> Result<([u8; 8], Vec<u8>)> {
    if msg.len() < 48 || &msg[0..8] != b"NTLMSSP\0" {
        return Err(EngineError::internal("smb invalid ntlm challenge"));
    }
    let mtype = u32::from_le_bytes(msg[8..12].try_into().unwrap());
    if mtype != 2 {
        return Err(EngineError::internal("smb expected ntlm type 2"));
    }
    let challenge: [u8; 8] = msg[24..32].try_into().unwrap();
    let ti_len = u16::from_le_bytes(msg[40..42].try_into().unwrap()) as usize;
    let ti_off = u32::from_le_bytes(msg[44..48].try_into().unwrap()) as usize;
    let target_info = if ti_len > 0 && ti_off + ti_len <= msg.len() {
        msg[ti_off..ti_off + ti_len].to_vec()
    } else {
        vec![0u8; 4] // MsvAvEOL
    };
    Ok((challenge, target_info))
}

fn hmac_md5(key: &[u8], data: &[u8]) -> [u8; 16] {
    let mut m = <HmacMd5 as Mac>::new_from_slice(key).unwrap();
    m.update(data);
    m.finalize().into_bytes().into()
}

fn build_ntlmv2_authenticate(
    user: &str,
    pass: &str,
    domain: &str,
    server_challenge: &[u8; 8],
    target_info: &[u8],
) -> Result<(Vec<u8>, [u8; 16])> {
    let nt_hash = md4(&encode_utf16le(pass));
    let identity = encode_utf16le(&format!("{}{}", user.to_uppercase(), domain));
    let resp_key_nt = hmac_md5(&nt_hash, &identity);

    let client_challenge = random_bytes(8)?;
    let timestamp = unix_ms_to_filetime(now_unix_millis());

    let mut temp = Vec::with_capacity(28 + target_info.len() + 4);
    temp.extend_from_slice(&[0x01, 0x01, 0x00, 0x00]); // RespType, HiRespType, Reserved
    temp.extend_from_slice(&0u32.to_le_bytes());
    temp.extend_from_slice(&timestamp.to_le_bytes());
    temp.extend_from_slice(&client_challenge);
    temp.extend_from_slice(&0u32.to_le_bytes());
    temp.extend_from_slice(target_info);
    temp.extend_from_slice(&0u32.to_le_bytes());

    let mut nt_in = Vec::with_capacity(8 + temp.len());
    nt_in.extend_from_slice(server_challenge);
    nt_in.extend_from_slice(&temp);
    let nt_proof = hmac_md5(&resp_key_nt, &nt_in);
    let session_base_key = hmac_md5(&resp_key_nt, &nt_proof);

    let mut nt_resp = Vec::with_capacity(16 + temp.len());
    nt_resp.extend_from_slice(&nt_proof);
    nt_resp.extend_from_slice(&temp);

    let lm_resp = [0u8; 24];
    let domain_b = encode_utf16le(domain);
    let user_b = encode_utf16le(user);
    let workstation_b = encode_utf16le("BOOKSTARK");

    let mut payload_off = 64u32;
    let lm_off = payload_off;
    payload_off += lm_resp.len() as u32;
    let nt_off = payload_off;
    payload_off += nt_resp.len() as u32;
    let dom_off = payload_off;
    payload_off += domain_b.len() as u32;
    let usr_off = payload_off;
    payload_off += user_b.len() as u32;
    let ws_off = payload_off;
    payload_off += workstation_b.len() as u32;
    let sk_off = payload_off;

    let mut out = Vec::with_capacity(sk_off as usize);
    out.extend_from_slice(b"NTLMSSP\0");
    out.extend_from_slice(&3u32.to_le_bytes()); // Type 3
    put_secbuf(&mut out, lm_resp.len(), lm_off);
    put_secbuf(&mut out, nt_resp.len(), nt_off);
    put_secbuf(&mut out, domain_b.len(), dom_off);
    put_secbuf(&mut out, user_b.len(), usr_off);
    put_secbuf(&mut out, workstation_b.len(), ws_off);
    put_secbuf(&mut out, 0, sk_off); // EncryptedRandomSessionKey (empty; KEY_EXCH not set)
    out.extend_from_slice(&NTLM_FLAGS.to_le_bytes());
    out.extend_from_slice(&lm_resp);
    out.extend_from_slice(&nt_resp);
    out.extend_from_slice(&domain_b);
    out.extend_from_slice(&user_b);
    out.extend_from_slice(&workstation_b);
    Ok((out, session_base_key))
}

fn put_secbuf(out: &mut Vec<u8>, len: usize, offset: u32) {
    out.extend_from_slice(&(len as u16).to_le_bytes());
    out.extend_from_slice(&(len as u16).to_le_bytes());
    out.extend_from_slice(&offset.to_le_bytes());
}

fn sp800_108_kdf(ki: &[u8; 16], label: &[u8], context: &[u8]) -> [u8; 16] {
    let mut mac = <HmacSha256 as Mac>::new_from_slice(ki).unwrap();
    mac.update(&1u32.to_be_bytes());
    mac.update(label);
    mac.update(&[0u8]);
    mac.update(context);
    mac.update(&128u32.to_be_bytes());
    let out = mac.finalize().into_bytes();
    out[..16].try_into().unwrap()
}

/// Pure Rust RFC 1320 MD4 (for NTLM password hash)
fn md4(input: &[u8]) -> [u8; 16] {
    let bit_len = (input.len() as u64) * 8;
    let mut msg = input.to_vec();
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_le_bytes());

    let mut a: u32 = 0x6745_2301;
    let mut b: u32 = 0xefcd_ab89;
    let mut c: u32 = 0x98ba_dcfe;
    let mut d: u32 = 0x1032_5476;

    for block in msg.chunks_exact(64) {
        let mut x = [0u32; 16];
        for i in 0..16 {
            x[i] = u32::from_le_bytes(block[i * 4..i * 4 + 4].try_into().unwrap());
        }
        let (aa, bb, cc, dd) = (a, b, c, d);

        let f = |x: u32, y: u32, z: u32| (x & y) | (!x & z);
        let g = |x: u32, y: u32, z: u32| (x & y) | (x & z) | (y & z);
        let h = |x: u32, y: u32, z: u32| x ^ y ^ z;

        for &i in &[0usize, 4, 8, 12] {
            a = a.wrapping_add(f(b, c, d)).wrapping_add(x[i]).rotate_left(3);
            d = d.wrapping_add(f(a, b, c)).wrapping_add(x[i + 1]).rotate_left(7);
            c = c.wrapping_add(f(d, a, b)).wrapping_add(x[i + 2]).rotate_left(11);
            b = b.wrapping_add(f(c, d, a)).wrapping_add(x[i + 3]).rotate_left(19);
        }
        for i in 0..4 {
            a = a.wrapping_add(g(b, c, d)).wrapping_add(x[i]).wrapping_add(0x5a82_7999).rotate_left(3);
            d = d.wrapping_add(g(a, b, c)).wrapping_add(x[i + 4]).wrapping_add(0x5a82_7999).rotate_left(5);
            c = c.wrapping_add(g(d, a, b)).wrapping_add(x[i + 8]).wrapping_add(0x5a82_7999).rotate_left(9);
            b = b.wrapping_add(g(c, d, a)).wrapping_add(x[i + 12]).wrapping_add(0x5a82_7999).rotate_left(13);
        }
        for &i in &[0usize, 2, 1, 3] {
            a = a.wrapping_add(h(b, c, d)).wrapping_add(x[i]).wrapping_add(0x6ed9_eba1).rotate_left(3);
            d = d.wrapping_add(h(a, b, c)).wrapping_add(x[i + 8]).wrapping_add(0x6ed9_eba1).rotate_left(9);
            c = c.wrapping_add(h(d, a, b)).wrapping_add(x[i + 4]).wrapping_add(0x6ed9_eba1).rotate_left(11);
            b = b.wrapping_add(h(c, d, a)).wrapping_add(x[i + 12]).wrapping_add(0x6ed9_eba1).rotate_left(15);
        }

        a = a.wrapping_add(aa);
        b = b.wrapping_add(bb);
        c = c.wrapping_add(cc);
        d = d.wrapping_add(dd);
    }

    let mut out = [0u8; 16];
    out[0..4].copy_from_slice(&a.to_le_bytes());
    out[4..8].copy_from_slice(&b.to_le_bytes());
    out[8..12].copy_from_slice(&c.to_le_bytes());
    out[12..16].copy_from_slice(&d.to_le_bytes());
    out
}
