use url::Url;

use crate::http_client::http_request;

fn allowed(provider: &str, target: &Url) -> bool {
    let domains: &[&str] = match provider {
        "115" => &["115.com", "115cdn.com", "anxia.com"],
        "aliyun" => &[
            "alipan.com",
            "aliyundrive.com",
            "aliyundrive.net",
            "aliyuncs.com",
            "aliyundrive.cloud",
        ],
        "baidu" => &["baidu.com", "baidupcs.com"],
        _ => return false,
    };
    target.scheme() == "https"
        && target.username().is_empty()
        && target.password().is_none()
        && target.port().unwrap_or(443) == 443
        && target.host_str().is_some_and(|host| {
            domains.iter().any(|domain| {
                host == *domain
                    || host
                        .strip_suffix(domain)
                        .is_some_and(|prefix| prefix.ends_with('.'))
            })
        })
}

pub async fn read(
    session: &str,
    provider: &str,
    address: &str,
    max: usize,
) -> Result<Vec<u8>, String> {
    let mut url = Url::parse(address).map_err(|_| "无效的网盘下载地址".to_string())?;
    let mut headers = Vec::new();
    if provider == "baidu" {
        headers.push(("User-Agent".into(), "pan.baidu.com".into()));
    }
    if max > 0 {
        headers.push(("Range".into(), format!("bytes=0-{}", max - 1)));
    }
    let limit = if max == 0 { 128 * 1024 * 1024 } else { max };
    for _ in 0..5 {
        if !allowed(provider, &url) {
            return Err("网盘下载地址不属于服务商".into());
        }
        let response = http_request(
            session,
            "GET",
            url.as_str(),
            &headers,
            &[],
            false,
            limit,
            false,
        )
        .await?;
        if matches!(response.status, 301 | 302 | 303 | 307 | 308) {
            let target = response
                .header("location")
                .ok_or("网盘没有提供下载重定向地址")?;
            url = url
                .join(target)
                .map_err(|_| "无效的网盘下载重定向地址".to_string())?;
            continue;
        }
        if !matches!(response.status, 200 | 206) {
            return Err(format!("下载失败（HTTP {}）", response.status));
        }
        if max == 0 && response.body.len() == limit {
            return Err("文件超出工具单次下载上限".into());
        }
        return Ok(response.body);
    }
    Err("网盘下载重定向次数过多".into())
}
