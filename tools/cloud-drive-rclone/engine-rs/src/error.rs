use std::fmt;

#[derive(Debug, Clone)]
pub enum EngineError {
    Public(String),
    Internal(String),
    Cancelled,
    NotFound,
}

impl EngineError {
    pub fn public(msg: impl Into<String>) -> Self {
        Self::Public(msg.into())
    }

    pub fn internal(msg: impl Into<String>) -> Self {
        Self::Internal(msg.into())
    }

    pub fn display_message(&self) -> String {
        match self {
            Self::Public(msg) => msg.clone(),
            Self::Cancelled => "操作已取消".to_string(),
            Self::NotFound => "远端文件或文件夹不存在".to_string(),
            Self::Internal(raw) => {
                let lower = raw.to_lowercase();
                if lower.contains("bookstark_socket") {
                    "BookStark TCP 桥接连接失败，请检查桥接权限及远端地址".to_string()
                } else if lower.contains("timeout") || lower.contains("timed out") {
                    "连接超时，请检查网络或远端地址".to_string()
                } else if lower.contains("invalidcertificate")
                    || lower.contains("invalid certificate")
                    || lower.contains("unknownissuer")
                    || lower.contains("unknown issuer")
                    || lower.contains("notvalidforname")
                    || lower.contains("certificate")
                    || lower.contains("x509")
                {
                    "无法验证远端的 TLS 证书".to_string()
                } else if lower.contains("tls handshake") || lower.contains("tls stream") || lower.contains("tls decrypt") {
                    format!("TLS 安全连接异常：{raw}")
                } else if lower.contains("host key") {
                    "SFTP 主机公钥校验失败".to_string()
                } else if lower.contains("invalid_grant") {
                    "授权已过期，请重新授权或导入更新的配置".to_string()
                } else if lower.contains("401")
                    || lower.contains("unauthorized")
                    || lower.contains("authentication")
                    || lower.contains("logon_failure")
                {
                    "远端认证失败，请检查账号或授权".to_string()
                } else if lower.contains("403")
                    || lower.contains("forbidden")
                    || lower.contains("access denied")
                    || lower.contains("permission denied")
                {
                    "远端拒绝访问，请检查目录权限或授权范围".to_string()
                } else if lower.contains("404") || lower.contains("not found") {
                    "远端文件或文件夹不存在".to_string()
                } else {
                    format!("远端操作失败：{raw}")
                }
            }
        }
    }
}

impl fmt::Display for EngineError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.display_message())
    }
}

impl std::error::Error for EngineError {}

pub type Result<T> = std::result::Result<T, EngineError>;
