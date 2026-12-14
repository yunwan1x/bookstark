package i18n

// These responses are delivered by the API, not looked up by page scripts.
// Keep them out of JSBundle, including the small login/register dictionary.
var authFeedback = map[string]map[string]string{
	"zh": {
		"api.register.ready":     "注册成功，请登录",
		"api.register.pending":   "注册成功，请等待管理员审批",
		"api.forgot.unavailable": "找回密码服务暂不可用，请联系管理员",
		"api.forgot.invalid":     "请输入有效的账号或注册邮箱",
		"api.forgot.rate_limit":  "请求过于频繁，请稍后再试",
		"api.forgot.sent":        "如果账号存在，重置密码邮件将发送到注册邮箱",
		"api.reset.invalid":      "重置链接无效或已过期",
		"api.reset.too_long":     "密码长度不能超过72位",
		"api.reset.rate_limit":   "重置尝试过于频繁，请稍后再试",
		"api.reset.failed":       "重置密码失败，请稍后再试",
		"api.reset.done":         "密码已重置，请使用新密码登录",
	},
	"en": {
		"api.register.ready":     "Registration successful. You can now log in.",
		"api.register.pending":   "Registration successful. Please wait for administrator approval.",
		"api.forgot.unavailable": "Password recovery is unavailable. Please contact an administrator.",
		"api.forgot.invalid":     "Enter a valid account or registered email address.",
		"api.forgot.rate_limit":  "Too many requests. Please try again later.",
		"api.forgot.sent":        "If the account exists, a reset email will be sent to its registered address.",
		"api.reset.invalid":      "The reset link is invalid or has expired.",
		"api.reset.too_long":     "Password must not exceed 72 characters",
		"api.reset.rate_limit":   "Too many reset attempts. Please try again later.",
		"api.reset.failed":       "Password reset failed. Please try again later.",
		"api.reset.done":         "Password reset. Log in with your new password.",
	},
}

// MakeAuthT supplements the shared catalog with server-only auth messages.
func MakeAuthT(lang string) func(string) string {
	shared := MakeT(lang)
	return func(key string) string {
		if value, ok := authFeedback[lang][key]; ok {
			return value
		}
		if value, ok := authFeedback[DefaultLang][key]; ok {
			return value
		}
		return shared(key)
	}
}
