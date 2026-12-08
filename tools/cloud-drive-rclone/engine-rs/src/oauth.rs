use crate::config::reveal;
use crate::error::{EngineError, Result};
use crate::net::http::{self, HttpRequest};
use crate::net::{get_global_string, CancelToken};
use crate::util::{now_unix_secs, parse_date_to_unix_secs, random_bytes, unix_secs_to_iso};
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use url::Url;

const DRIVE_REDIRECT: &str = "http://127.0.0.1:53682/";
const ONEDRIVE_REDIRECT: &str = "http://localhost:53682/";
const ALIPAN_REDIRECT: &str = "http://localhost:53682/";
const BAIDU_REDIRECT: &str = "oob";

#[derive(Debug, Clone, Deserialize)]
struct PublicClient {
    id: String,
    obscured: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredToken {
    pub access_token: String,
    #[serde(default)]
    pub token_type: String,
    #[serde(default)]
    pub refresh_token: String,
    #[serde(default)]
    pub expiry: String,
}

#[derive(Debug, Clone)]
pub struct OAuthAttempt {
    pub state: String,
    pub verifier: String,
    pub provider: String,
    pub client_id: String,
    pub client_secret: String,
    pub redirect_url: String,
    pub token_url: String,
    pub values: BTreeMap<String, String>,
    pub expires_at: i64,
}

fn resolve_client(provider: &str, values: &BTreeMap<String, String>) -> Result<(String, String)> {
    let custom_id = values.get("client_id").map(|s| s.trim()).unwrap_or("");
    let custom_secret = values.get("client_secret").map(|s| s.trim()).unwrap_or("");
    if matches!(provider, "alipan" | "baidupan") {
        if custom_id.is_empty() || custom_secret.is_empty() {
            return Err(EngineError::public("请先填写开放平台 Client ID 和 Client Secret"));
        }
        return Ok((custom_id.to_string(), custom_secret.to_string()));
    }
    let raw_defaults = get_global_string("cloudDriveOAuthDefaults")
        .ok_or_else(|| EngineError::internal("missing cloudDriveOAuthDefaults"))?;
    let defaults: BTreeMap<String, PublicClient> = serde_json::from_str(&raw_defaults)
        .map_err(|e| EngineError::internal(format!("parse oauth defaults: {e}")))?;
    if !custom_id.is_empty() {
        if custom_secret.is_empty() {
            return Err(EngineError::public(
                "使用自有桌面客户端时，请填写 Client ID 和 Client Secret",
            ));
        }
        return Ok((custom_id.to_string(), custom_secret.to_string()));
    }
    let client = defaults
        .get(provider)
        .ok_or_else(|| EngineError::public("该连接类型不支持浏览器授权"))?;
    let secret = reveal(&client.obscured)?;
    Ok((client.id.clone(), secret))
}

pub fn begin_oauth(mut values: BTreeMap<String, String>) -> Result<(String, OAuthAttempt)> {
    let provider = values.get("type").cloned().unwrap_or_default();
    let (client_id, client_secret) = resolve_client(&provider, &values)?;

    let (auth_url, token_url, redirect_url, scope, extra_params, use_pkce): (
        &str,
        &str,
        &str,
        &str,
        &[(&str, &str)],
        bool,
    ) = match provider.as_str() {
        "drive" => (
            "https://accounts.google.com/o/oauth2/v2/auth",
            "https://oauth2.googleapis.com/token",
            DRIVE_REDIRECT,
            "https://www.googleapis.com/auth/drive",
            &[("access_type", "offline"), ("prompt", "consent")],
            true,
        ),
        "onedrive" => {
            values.insert(
                "access_scopes".to_string(),
                "Files.ReadWrite offline_access".to_string(),
            );
            (
                "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
                "https://login.microsoftonline.com/common/oauth2/v2.0/token",
                ONEDRIVE_REDIRECT,
                "Files.ReadWrite offline_access",
                &[("prompt", "select_account")],
                true,
            )
        }
        "baidupan" => (
            "https://openapi.baidu.com/oauth/2.0/authorize",
            "https://openapi.baidu.com/oauth/2.0/token",
            BAIDU_REDIRECT,
            "basic,netdisk",
            &[("display", "page"), ("qrcode", "1"), ("force_login", "1")],
            false,
        ),
        "alipan" => {
            values.insert("alipan_mode".to_string(), "oauth".to_string());
            (
                "https://openapi.alipan.com/oauth/authorize",
                "https://openapi.alipan.com/oauth/access_token",
                ALIPAN_REDIRECT,
                "user:base,file:all:read,file:all:write",
                &[],
                false,
            )
        }
        _ => return Err(EngineError::public("该连接类型不支持浏览器授权")),
    };

    let state = URL_SAFE_NO_PAD.encode(random_bytes(24)?);
    let verifier = if use_pkce {
        URL_SAFE_NO_PAD.encode(random_bytes(32)?)
    } else {
        String::new()
    };

    let mut url = Url::parse(auth_url).map_err(|_| EngineError::internal("bad auth url"))?;
    {
        let mut q = url.query_pairs_mut();
        q.append_pair("client_id", &client_id);
        q.append_pair("redirect_uri", redirect_url);
        q.append_pair("response_type", "code");
        q.append_pair("scope", scope);
        q.append_pair("state", &state);
        if use_pkce {
            let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
            q.append_pair("code_challenge", &challenge);
            q.append_pair("code_challenge_method", "S256");
        }
        for (k, v) in extra_params {
            q.append_pair(k, v);
        }
    }

    let attempt = OAuthAttempt {
        state,
        verifier,
        provider,
        client_id,
        client_secret,
        redirect_url: redirect_url.to_string(),
        token_url: token_url.to_string(),
        values,
        expires_at: now_unix_secs() + 20 * 60,
    };
    Ok((url.to_string(), attempt))
}

fn form_encode(pairs: &[(&str, &str)]) -> String {
    let mut ser = url::form_urlencoded::Serializer::new(String::new());
    for (k, v) in pairs {
        ser.append_pair(k, v);
    }
    ser.finish()
}

fn extract_aad_code(desc: &str) -> Option<String> {
    for word in desc.split(|c: char| !c.is_ascii_alphanumeric()) {
        if word.starts_with("AADSTS") && word.len() > 6 && word[6..].chars().all(|c| c.is_ascii_digit()) {
            return Some(word.to_string());
        }
    }
    None
}

fn oauth_error(code: &str, desc: &str) -> EngineError {
    match code {
        "rate_limit_exceeded" => EngineError::public(
            "Google 公共客户端达到登录限流。请稍后重试、导入已有配置，或使用自有桌面客户端",
        ),
        "access_denied" => EngineError::public("网盘授权被取消或拒绝"),
        "invalid_grant" => {
            if let Some(aad) = extract_aad_code(desc) {
                EngineError::public(format!("Microsoft 未接受授权码（{aad}）。请重新授权"))
            } else {
                EngineError::public("授权码已失效，请重新授权")
            }
        }
        _ => {
            if let Some(aad) = extract_aad_code(desc) {
                EngineError::public(format!("Microsoft 拒绝授权（{aad}）"))
            } else {
                EngineError::public("服务商未签发令牌，请检查授权页面的提示")
            }
        }
    }
}

#[derive(Deserialize)]
struct TokenExchangeResp {
    access_token: Option<String>,
    token_type: Option<String>,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
    error: Option<String>,
    error_description: Option<String>,
}

pub async fn complete_oauth(
    attempt: OAuthAttempt,
    raw_callback: &str,
    cancel: &CancelToken,
) -> Result<BTreeMap<String, String>> {
    if now_unix_secs() > attempt.expires_at {
        return Err(EngineError::public("请生成新的授权链接"));
    }
    let trimmed = raw_callback.trim();
    let auth_code = if attempt.redirect_url == "oob" && !trimmed.contains("://") {
        if trimmed.is_empty() || trimmed.len() > 8192 {
            return Err(EngineError::public("请粘贴百度授权页面显示的授权码"));
        }
        trimmed.to_string()
    } else {
        let parsed = Url::parse(trimmed).map_err(|_| {
            EngineError::public(format!(
                "请粘贴以 {} 开头的完整回调 URL",
                attempt.redirect_url
            ))
        })?;
        if attempt.redirect_url != "oob" {
            let expected = Url::parse(&attempt.redirect_url).unwrap();
            if parsed.scheme() != expected.scheme()
                || parsed.host_str() != expected.host_str()
                || parsed.port() != expected.port()
                || parsed.path() != expected.path()
                || !parsed.username().is_empty()
                || parsed.password().is_some()
                || parsed.fragment().is_some()
            {
                return Err(EngineError::public(format!(
                    "请粘贴以 {} 开头的完整回调 URL",
                    attempt.redirect_url
                )));
            }
        }
        let mut states = Vec::new();
        let mut codes = Vec::new();
        let mut err_code = String::new();
        let mut err_desc = String::new();
        for (k, v) in parsed.query_pairs() {
            match k.as_ref() {
                "state" => states.push(v.into_owned()),
                "code" => codes.push(v.into_owned()),
                "error" => err_code = v.into_owned(),
                "error_description" => err_desc = v.into_owned(),
                _ => {}
            }
        }
        if attempt.redirect_url != "oob" && (states.len() != 1 || states[0] != attempt.state) {
            return Err(EngineError::public("回调与当前授权不匹配，请使用本页生成的链接"));
        }
        if !err_code.is_empty() {
            return Err(oauth_error(&err_code, &err_desc));
        }
        if codes.len() != 1 || codes[0].is_empty() || codes[0].len() > 8192 {
            return Err(EngineError::public("回调地址中缺少授权码"));
        }
        codes[0].clone()
    };

    let resp = if attempt.provider == "alipan" {
        let body = serde_json::to_vec(&serde_json::json!({
            "grant_type": "authorization_code",
            "code": auth_code,
            "client_id": attempt.client_id,
            "client_secret": attempt.client_secret,
        }))
        .unwrap();
        http::send(
            HttpRequest::new("POST", &attempt.token_url)
                .header("Content-Type", "application/json")
                .body(&body),
            cancel,
        )
        .await?
    } else if attempt.provider == "baidupan" {
        let q = form_encode(&[
            ("grant_type", "authorization_code"),
            ("code", &auth_code),
            ("client_id", &attempt.client_id),
            ("client_secret", &attempt.client_secret),
            ("redirect_uri", &attempt.redirect_url),
        ]);
        http::send(
            HttpRequest::new("GET", &format!("{}?{q}", attempt.token_url))
                .header("Accept", "application/json"),
            cancel,
        )
        .await?
    } else {
        let form = form_encode(&[
            ("grant_type", "authorization_code"),
            ("code", &auth_code),
            ("redirect_uri", &attempt.redirect_url),
            ("client_id", &attempt.client_id),
            ("client_secret", &attempt.client_secret),
            ("code_verifier", &attempt.verifier),
        ]);
        http::send(
            HttpRequest::new("POST", &attempt.token_url)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("Accept", "application/json")
                .body(form.as_bytes()),
            cancel,
        )
        .await?
    };

    let parsed_tok: TokenExchangeResp = serde_json::from_slice(&resp.body)
        .map_err(|_| EngineError::public("令牌接口返回格式异常"))?;
    if let Some(code) = parsed_tok.error.as_deref() {
        return Err(oauth_error(code, parsed_tok.error_description.as_deref().unwrap_or("")));
    }
    let access_token = parsed_tok
        .access_token
        .filter(|s| !s.is_empty())
        .ok_or_else(|| EngineError::public("服务商未返回访问令牌"))?;
    let refresh_token = parsed_tok
        .refresh_token
        .filter(|s| !s.is_empty())
        .ok_or_else(|| EngineError::public("授权未返回刷新令牌，请重新授权并同意离线访问"))?;

    let mut values = attempt.values;
    if matches!(attempt.provider.as_str(), "alipan" | "baidupan") {
        values.insert("access_token".to_string(), access_token);
        values.insert("refresh_token".to_string(), refresh_token);
        return Ok(values);
    }

    let expiry_secs = now_unix_secs() + parsed_tok.expires_in.unwrap_or(3600);
    let stored = StoredToken {
        access_token: access_token.clone(),
        token_type: parsed_tok.token_type.unwrap_or_else(|| "Bearer".to_string()),
        refresh_token,
        expiry: unix_secs_to_iso(expiry_secs),
    };
    values.insert(
        "token".to_string(),
        serde_json::to_string(&stored).map_err(|e| EngineError::internal(e.to_string()))?,
    );

    if attempt.provider == "onedrive" {
        let drive_resp = http::send(
            HttpRequest::new("GET", "https://graph.microsoft.com/v1.0/me/drive?$select=id,driveType")
                .header("Authorization", format!("Bearer {access_token}")),
            cancel,
        )
        .await?;
        #[derive(Deserialize)]
        struct DriveResp {
            id: Option<String>,
            #[serde(rename = "driveType")]
            drive_type: Option<String>,
        }
        let info: DriveResp = serde_json::from_slice(&drive_resp.body).unwrap_or(DriveResp {
            id: None,
            drive_type: None,
        });
        let (Some(id), Some(dtype)) = (info.id.filter(|s| !s.is_empty()), info.drive_type.filter(|s| !s.is_empty())) else {
            return Err(EngineError::public(
                "Microsoft 已签发令牌，但无法识别默认 OneDrive，请检查账号是否已开通网盘",
            ));
        };
        values.insert("drive_id".to_string(), id);
        values.insert("drive_type".to_string(), dtype);
    }

    Ok(values)
}

/// Returns a fresh access_token, refreshing via refresh_token if expired or within 60s of expiry.
/// If refreshed, returns `Some(new_token_json)` so caller can persist back into ConfigFile.
pub async fn ensure_fresh_token(
    provider: &str,
    values: &BTreeMap<String, String>,
    cancel: &CancelToken,
) -> Result<(String, Option<String>)> {
    let raw_tok = values
        .get("token")
        .ok_or_else(|| EngineError::public("连接缺少 OAuth 令牌，请重新授权"))?;
    let mut tok: StoredToken =
        serde_json::from_str(raw_tok).map_err(|_| EngineError::public("连接令牌格式无效"))?;

    let exp_secs = parse_date_to_unix_secs(&tok.expiry).unwrap_or(0);
    if !tok.access_token.is_empty() && exp_secs > now_unix_secs() + 60 {
        return Ok((tok.access_token, None));
    }
    if tok.refresh_token.is_empty() {
        if !tok.access_token.is_empty() {
            return Ok((tok.access_token, None));
        }
        return Err(EngineError::public("授权已过期且缺少刷新令牌，请重新授权"));
    }

    let (client_id, client_secret) = resolve_client(provider, values)?;
    let token_url = match provider {
        "drive" => "https://oauth2.googleapis.com/token",
        "onedrive" => "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        _ => return Err(EngineError::internal("unknown oauth provider")),
    };
    let form = form_encode(&[
        ("grant_type", "refresh_token"),
        ("refresh_token", &tok.refresh_token),
        ("client_id", &client_id),
        ("client_secret", &client_secret),
    ]);
    let resp = http::send(
        HttpRequest::new("POST", token_url)
            .header("Content-Type", "application/x-www-form-urlencoded")
            .header("Accept", "application/json")
            .body(form.as_bytes()),
        cancel,
    )
    .await?;
    let parsed: TokenExchangeResp = serde_json::from_slice(&resp.body)
        .map_err(|_| EngineError::internal("invalid_grant: token refresh parse failed"))?;
    if let Some(err) = parsed.error {
        return Err(EngineError::internal(format!(
            "{err}: {}",
            parsed.error_description.unwrap_or_default()
        )));
    }
    let access_token = parsed
        .access_token
        .filter(|s| !s.is_empty())
        .ok_or_else(|| EngineError::internal("invalid_grant: missing access_token"))?;
    tok.access_token = access_token.clone();
    if let Some(rt) = parsed.refresh_token.filter(|s| !s.is_empty()) {
        tok.refresh_token = rt;
    }
    tok.expiry = unix_secs_to_iso(now_unix_secs() + parsed.expires_in.unwrap_or(3600));
    let new_json = serde_json::to_string(&tok).map_err(|e| EngineError::internal(e.to_string()))?;
    Ok((access_token, Some(new_json)))
}
