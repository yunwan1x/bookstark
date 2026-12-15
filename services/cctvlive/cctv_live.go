package cctvlive

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/md5"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

const appID = "519748109"
const platform = "5910204"
const authURL = "https://player-api.yangshipin.cn/v1/player/auth"
const tokenURL = "https://h5access.yangshipin.cn/web/open/token"
const liveURL = "https://player-api.yangshipin.cn/v1/player/get_live_info"
const ua = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.8154.6 Safari/537.36"

// Fixed official channel IDs; callers cannot supply URLs or arbitrary IDs.
var channels = map[string][2]string{"xjws": {"2050898603", "600152138"}, // 新疆卫视 (current official navigation)
	"cctv1":     {"2024078201", "600001859"}, // CCTV-1 综合
	"cctv2":     {"2024075401", "600001800"}, // CCTV-2 财经
	"cctv3":     {"2024068501", "600001801"}, // CCTV-3 综艺
	"cctv4":     {"2029797101", "600001814"}, // CCTV-4 中文国际
	"cctv5":     {"2024078401", "600001818"}, // CCTV-5 体育
	"cctv5plus": {"2024078001", "600001817"}, // CCTV-5+ 体育赛事
	"cctv6":     {"2030868901", "600001802"}, // CCTV-6 电影
	"cctv7":     {"2024072001", "600004092"}, // CCTV-7 国防军事
	"cctv8":     {"2029793001", "600001803"}, // CCTV-8 电视剧
	"cctv9":     {"2024078601", "600004078"}, // CCTV-9 纪录
	"cctv10":    {"2024078701", "600001805"}, // CCTV-10 科教
	"cctv11":    {"2027248701", "600001806"}, // CCTV-11 戏曲
	"cctv12":    {"2027248801", "600001807"}, // CCTV-12 社会与法
	"cctv13":    {"2029797201", "600001811"}, // CCTV-13 新闻
	"cctv14":    {"2027248901", "600001809"}, // CCTV-14 少儿
	"cctv15":    {"2027249001", "600001815"}, // CCTV-15 音乐
	"cctv16":    {"2027249101", "600098637"}, // CCTV-16 奥林匹克
	"cctv17":    {"2027249401", "600001810"}, // CCTV-17 农业
	"cctv4k":    {"2029810301", "600002264"}, // CCTV-4K 超高清
	"cctv8k": {"2026774101", "600156816"}, "cctv164k": {"2027249301", "600099502"},
	"zjws":      {"2024054703", "600002520"}, // 浙江卫视
	"hnws":      {"2024054803", "600002475"}, // 湖南卫视
	"jsws":      {"2024171103", "600002521"}, // 江苏卫视
	"dfws":      {"2024054503", "600002483"}, // 东方卫视
	"bjws":      {"2024052703", "600002309"}, // 北京卫视
	"hbws":      {"2024171203", "600002508"}, // 湖北卫视
	"gdws":      {"2024060903", "600002485"}, // 广东卫视
	"gxws":      {"2024060703", "600002509"}, // 广西卫视
	"hljws":     {"2029797003", "600002498"}, // 黑龙江卫视
	"hnws2":     {"2024055603", "600002506"}, // 海南卫视
	"cqws":      {"2024061103", "600002531"}, // 重庆卫视
	"szws":      {"2024061303", "600002481"}, // 深圳卫视
	"scws":      {"2024061403", "600002516"}, // 四川卫视
	"henanws":   {"2029797303", "600002525"}, // 河南卫视
	"fjdnhz":    {"2024061503", "600002484"}, // 东南卫视
	"gzhws":     {"2024061603", "600002490"}, // 贵州卫视
	"jxws":      {"2024061703", "600002503"}, // 江西卫视
	"lnws":      {"2024171303", "600002505"}, // 辽宁卫视
	"ahws":      {"2024171403", "600002532"}, // 安徽卫视
	"hbws2":     {"2024171503", "600002493"}, // 河北卫视
	"sdws":      {"2029787903", "600002513"}, // 山东卫视
	"tjws":      {"2019927003", "600152137"}, // 天津卫视
	"jlws":      {"2025561503", "600190405"}, // 吉林卫视
	"shanxiws":  {"2029795103", "600190400"}, // 陕西卫视
	"nxws":      {"2025608503", "600190737"}, // 宁夏卫视
	"nmgws":     {"2025561203", "600190401"}, // 内蒙古卫视
	"ynws":      {"2025561303", "600190402"}, // 云南卫视
	"shanxiws2": {"2025560803", "600190407"}, // 山西卫视
	"qhws":      {"2025559103", "600190406"}, // 青海卫视
	"gsws":      {"2025561703", "600190408"}, // 甘肃卫视
	"btws":      {"2025990501", "600193252"}, // 兵团卫视
	"xzws":      {"2025558003", "600190403"}, // 西藏卫视
}

// Result contains metadata only. This package never downloads playlists or video.
type Result struct {
	URL       string `json:"url"`
	Transform string `json:"transform"`
}
type apiError struct {
	status int
	code   string
}

func (e *apiError) Error() string          { return e.code }
func errAPI(status int, code string) error { return &apiError{status, code} }
func md(s string) string                   { return fmt.Sprintf("%x", md5.Sum([]byte(s))) }
func random(n int, alphabet string) (string, error) {
	b := make([]byte, n)
	if _, e := rand.Read(b); e != nil {
		return "", e
	}
	for i := range b {
		b[i] = alphabet[int(b[i])%len(alphabet)]
	}
	return string(b), nil
}

const alpha = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

func find(m any, key string) any {
	switch v := m.(type) {
	case map[string]any:
		if x, ok := v[key]; ok {
			return x
		}
		for _, x := range v {
			if r := find(x, key); r != nil {
				return r
			}
		}
	case []any:
		for _, x := range v {
			if r := find(x, key); r != nil {
				return r
			}
		}
	}
	return nil
}
func str(v any) string {
	if v == nil {
		return ""
	}
	return fmt.Sprint(v)
}
func num(v any) int64 { n, _ := strconv.ParseInt(str(v), 10, 64); return n }
func ckey(cnlid, guid string, ts int64) string {
	raw := "|" + cnlid + "|" + strconv.FormatInt(ts, 10) + "|mg3c3b04ba|V1.0.0|" + guid + "|" + platform + "|https://www.yangshipin.c|mozilla/5.0 (windows nt ||Mozilla|Netscape|Win32|"
	var hash int32
	for _, r := range raw {
		hash = hash*31 + int32(r)
	}
	plain := []byte("|" + strconv.FormatInt(int64(hash), 10) + raw)
	pad := aes.BlockSize - len(plain)%aes.BlockSize
	for i := 0; i < pad; i++ {
		plain = append(plain, byte(pad))
	}
	key, _ := hex.DecodeString("48e5918a74ae21c972b90cce8af6c8be")
	iv, _ := hex.DecodeString("9a7e7d23610266b1d9fbf98581384d92")
	block, _ := aes.NewCipher(key)
	out := make([]byte, len(plain))
	cipher.NewCBCEncrypter(block, iv).CryptBlocks(out, plain)
	return "--01" + strings.ToUpper(hex.EncodeToString(out))
}
func ticket(pid, guid, rnd string, ts int64) string {
	key, _ := hex.DecodeString("6a70e9ac007ccc384c28a88dfd2211decb66494bca83bd6178f85732b2eacc9594e4e5ab720ec3a43e87b3c72b86192ff0dfea8fa8f47794d8792668438c")
	b := []byte(pid + "&" + strconv.FormatInt(ts, 10) + "&" + guid + "&" + appID + "&" + rnd)
	for i := range b {
		if i < len(key) {
			b[i] ^= key[i]
		}
	}
	return hex.EncodeToString(b)
}

// NewResolver uses only fixed official metadata endpoints, with no proxy or redirect.
func NewResolver() func(context.Context, string) (Result, error) {
	resolve := resolver(officialClient())
	return func(ctx context.Context, key string) (Result, error) {
		ids := DefaultIDs(key)
		if !ids.Valid() {
			return Result{}, errAPI(400, "UNSUPPORTED_CHANNEL")
		}
		return resolve(ctx, ids)
	}
}

// PreviewIDs resolves a single unsaved mapping for an authenticated administrator.
func PreviewIDs(ctx context.Context, ids OfficialIDs) (Result, error) {
	if !ids.Valid() {
		return Result{}, errAPI(400, "INVALID_CHANNEL_MAPPING")
	}
	return resolver(officialClient())(ctx, ids)
}
func officialClient() *http.Client {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.Proxy = nil
	client := &http.Client{Transport: transport, Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return errors.New("redirect rejected") }}
	return client
}
func resolver(client *http.Client) func(context.Context, OfficialIDs) (Result, error) {
	return func(ctx context.Context, ids OfficialIDs) (Result, error) {
		cnlid, pid := ids.StreamID, ids.PID
		a, e := random(8, "abcdefghijklmnopqrstuvwxyz0123456789")
		if e != nil {
			return Result{}, e
		}
		b, e := random(11, "abcdefghijklmnopqrstuvwxyz0123456789")
		if e != nil {
			return Result{}, e
		}
		guid := a + "_" + b
		request := func(endpoint, body string, headers map[string]string) (map[string]any, error) {
			method := http.MethodGet
			if body != "" {
				method = http.MethodPost
			}
			req, e := http.NewRequestWithContext(ctx, method, endpoint, strings.NewReader(body))
			if e != nil {
				return nil, e
			}
			req.Header.Set("Origin", "https://www.yangshipin.cn")
			req.Header.Set("Referer", "https://www.yangshipin.cn/")
			req.Header.Set("User-Agent", ua)
			req.Header.Set("yspappid", appID)
			req.Header.Set("Cookie", "guid="+guid+"; versionName=99.99.99; versionCode=999999; vplatform=109; platformVersion=Chrome; deviceModel=159; newLogin=1; pc_version=1.1.16; ysp_uinfo_pc=")
			for k, v := range headers {
				req.Header.Set(k, v)
			}
			resp, e := client.Do(req)
			if e != nil {
				return nil, e
			}
			defer resp.Body.Close()
			if resp.StatusCode != 200 {
				return nil, errAPI(502, "UPSTREAM_HTTP_ERROR")
			}
			raw, e := io.ReadAll(io.LimitReader(resp.Body, (1<<20)+1))
			if e != nil || len(raw) > 1<<20 {
				return nil, errAPI(502, "INVALID_UPSTREAM_RESPONSE")
			}
			var data map[string]any
			dec := json.NewDecoder(strings.NewReader(string(raw)))
			dec.UseNumber()
			if dec.Decode(&data) != nil || data == nil {
				return nil, errAPI(502, "INVALID_UPSTREAM_RESPONSE")
			}
			return data, nil
		}
		rnd, e := random(10, alpha)
		if e != nil {
			return Result{}, e
		}
		authFields := url.Values{"pid": {pid}, "guid": {guid}, "appid": {"ysp_pc"}, "rand_str": {rnd}, "signature": {md("appid=ysp_pc&guid=" + guid + "&pid=" + pid + "&rand_str=" + rnd + "n@7QKk%YeSjfw%22")}}
		auth, e := request(authURL, authFields.Encode(), map[string]string{"Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"})
		if e != nil {
			return Result{}, e
		}
		if str(auth["code"]) != "0" {
			return Result{}, errAPI(502, "AUTH_FAILED")
		}
		authToken, ts := str(find(auth, "token")), num(find(auth, "ts"))
		if authToken == "" || ts <= 0 {
			return Result{}, errAPI(502, "INVALID_AUTH_RESPONSE")
		}
		tsms := strconv.FormatInt(ts*1000, 10)
		query := url.Values{"yspappid": {appID}, "guid": {guid}, "vappid": {"59306155"}, "vsecret": {"b42702bf7309a179d102f3d51b1add2fda0bc7ada64cb801"}, "raw": {"1"}, "version": {"v1"}, "ts": {tsms}, "rnd": {md("token_rnd;" + appID + ";v1;" + guid + ";" + tsms + ";")}}
		token, e := request(tokenURL+"?"+query.Encode(), "", nil)
		if e != nil {
			return Result{}, e
		}
		sdkToken := str(find(token, "token"))
		if str(token["ret"]) != "0" || sdkToken == "" {
			return Result{}, errAPI(502, "TOKEN_FAILED")
		}
		rnd, e = random(10, alpha)
		if e != nil {
			return Result{}, e
		}
		fields := map[string]any{"adjust": 1, "appVer": "V1.0.0", "app_version": "V1.0.0", "cKey": ckey(cnlid, guid, ts), "channel": "ysp_tx", "cmd": "2", "cnlid": cnlid, "defn": "fhd", "devid": "devid", "dtype": "1", "encryptVer": "8.1", "guid": guid, "livepid": pid, "otype": "ojson", "platform": platform, "rand_str": rnd, "sphttps": "1", "stream": "2"}
		keys := make([]string, 0, len(fields))
		for k := range fields {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		parts := make([]string, 0, len(keys))
		for _, k := range keys {
			parts = append(parts, k+"="+str(fields[k]))
		}
		signature := md(strings.Join(parts, "&") + "0f$IVHi9Qno?G")
		sdkKeys := []string{"adjust", "app_version", "appVer", "channel", "cKey", "cmd", "cnlid", "defn", "devid", "dtype", "encryptVer", "guid", "livepid", "otype", "platform", "sphttps", "stream"}
		parts = nil
		for _, k := range sdkKeys {
			parts = append(parts, k+"="+str(fields[k]))
		}
		sdkInput := md(strings.Join(parts, "&"))
		rnd, e = random(10, alpha)
		if e != nil {
			return Result{}, e
		}
		requestID := "999999" + rnd + strconv.FormatInt(ts*1000+time.Now().UnixMilli()%1000, 10)
		input := sdkInput + "-" + guid + "-1-" + requestID
		sdkSign := md(guid + ";www.yangshipin.cn;" + sdkToken + ";https:;" + appID + ";" + input + ";")
		rnd, e = random(10, alpha)
		if e != nil {
			return Result{}, e
		}
		fields["signature"] = signature
		body, _ := json.Marshal(fields)
		data, e := request(liveURL, string(body), map[string]string{"Content-Type": "application/json;charset=UTF-8", "yspplayertoken": authToken, "yspticket": ticket(pid, guid, rnd, ts), "seqid": "1", "request-id": requestID, "yspsdkinput": sdkInput, "yspsdksign": sdkSign + "-" + input})
		if e != nil {
			return Result{}, e
		}
		if str(data["code"]) != "0" {
			return Result{}, errAPI(502, "LIVE_FAILED")
		}
		if code := num(find(data, "iretcode")); code != 0 {
			if code == 5 {
				return Result{}, errAPI(403, "REGION_OR_COPYRIGHT_RESTRICTED")
			}
			return Result{}, errAPI(502, "UPSTREAM_REJECTED")
		}
		rawURL := str(find(data, "playurl"))
		if rawURL == "" {
			return Result{}, errAPI(502, "NO_PLAYURL")
		}
		if ext, ok := find(data, "extended_param").(string); ok && ext != "" {
			if !strings.HasPrefix(ext, "&") && !strings.HasPrefix(ext, "?") {
				ext = "&" + ext
			}
			rawURL += ext
		}
		u, e := url.Parse(rawURL)
		if e != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil {
			return Result{}, errAPI(502, "INVALID_PLAYURL")
		}
		transform := ""
		if str(find(data, "encrypt")) == "2" {
			transform = "ysp-tea"
		} else if strings.Contains(strings.ToLower(rawURL), "cdrmld") || strings.Contains(strings.ToLower(rawURL), "cctvwbcd") {
			transform = "h5e"
		}
		return Result{u.String(), transform}, nil
	}
}

type call struct {
	ctx    context.Context
	cancel context.CancelFunc
	done   chan struct{}
	users  int
	result Result
	err    error
}
type cached struct {
	result Result
	err    error
	until  time.Time
}
type lookupKey struct {
	channel string
	ids     OfficialIDs
}
type Handler struct {
	lookup  func(string) (OfficialIDs, error)
	mu      sync.Mutex
	pending map[lookupKey]*call
	cache   map[lookupKey]cached
	resolve func(context.Context, OfficialIDs) (Result, error)
	timeout time.Duration
}

func NewHandler(lookup func(string) (OfficialIDs, error)) *Handler {
	h := newHandler(resolver(officialClient()), 15*time.Second)
	h.lookup = lookup
	return h
}
func newHandler(resolve func(context.Context, OfficialIDs) (Result, error), timeout time.Duration) *Handler {
	return &Handler{lookup: func(key string) (OfficialIDs, error) { return DefaultIDs(key), nil }, pending: map[lookupKey]*call{}, cache: map[lookupKey]cached{}, resolve: resolve, timeout: timeout}
}
func reply(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
func respond(w http.ResponseWriter, r Result, e error) {
	if e == nil {
		reply(w, 200, r)
		return
	}
	status, code := 502, "UPSTREAM_FAILED"
	var ae *apiError
	if errors.As(e, &ae) {
		status, code = ae.status, ae.code
	}
	if errors.Is(e, context.DeadlineExceeded) {
		status, code = 504, "UPSTREAM_TIMEOUT"
	}
	message := "央视频线路暂时不可用，请稍后重试"
	if status == 403 {
		message = "当前服务器出口受频道地区或版权限制"
	}
	reply(w, status, map[string]string{"error": code, "message": message})
}
func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/api/cctv-live/resolve" {
		reply(w, 404, map[string]string{"error": "NOT_FOUND"})
		return
	}
	if r.Method != "GET" {
		w.Header().Set("Allow", "GET")
		reply(w, 405, map[string]string{"error": "METHOD_NOT_ALLOWED"})
		return
	}
	q, e := url.ParseQuery(r.URL.RawQuery)
	channel := q.Get("channel")
	_, ok := channels[channel]
	if e != nil || !ok || len(q["channel"]) != 1 {
		reply(w, 400, map[string]string{"error": "UNSUPPORTED_CHANNEL"})
		return
	}
	var ids OfficialIDs
	if len(q) == 1 {
		var err error
		ids, err = h.lookup(channel)
		if err != nil || !ids.Valid() {
			reply(w, 500, map[string]string{"error": "INVALID_CHANNEL_MAPPING"})
			return
		}
	} else if len(q) == 3 && len(q["pid"]) == 1 && len(q["streamId"]) == 1 {
		ids = OfficialIDs{PID: q.Get("pid"), StreamID: q.Get("streamId")}
		if !ids.Valid() {
			reply(w, 400, map[string]string{"error": "INVALID_IDS"})
			return
		}
	} else {
		reply(w, 400, map[string]string{"error": "UNSUPPORTED_CHANNEL"})
		return
	}
	key := lookupKey{channel, ids}
	h.mu.Lock()
	if c, ok := h.cache[key]; ok && time.Now().Before(c.until) {
		h.mu.Unlock()
		respond(w, c.result, c.err)
		return
	}
	c := h.pending[key]
	if c != nil && c.ctx.Err() != nil {
		h.mu.Unlock()
		reply(w, 429, map[string]string{"error": "BUSY"})
		return
	}
	if c == nil {
		if len(h.pending) >= 6 {
			h.mu.Unlock()
			reply(w, 429, map[string]string{"error": "BUSY"})
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), h.timeout)
		c = &call{ctx: ctx, cancel: cancel, done: make(chan struct{})}
		h.pending[key] = c
		go func() {
			result, err := h.resolve(ctx, ids)
			if ctx.Err() != nil {
				err = ctx.Err()
			}
			h.mu.Lock()
			c.result, c.err = result, err
			ttl := 30 * time.Second
			if err != nil {
				ttl = 5 * time.Second
			}
			if !errors.Is(err, context.Canceled) {
				for old, entry := range h.cache {
					if !time.Now().Before(entry.until) {
						delete(h.cache, old)
					}
				}
				h.cache[key] = cached{result, err, time.Now().Add(ttl)}
			}
			delete(h.pending, key)
			close(c.done)
			h.mu.Unlock()
			cancel()
		}()
	}
	c.users++
	h.mu.Unlock()
	defer func() {
		h.mu.Lock()
		c.users--
		if c.users == 0 && h.pending[key] == c {
			c.cancel()
		}
		h.mu.Unlock()
	}()
	select {
	case <-r.Context().Done():
		return
	case <-c.done:
		respond(w, c.result, c.err)
	}
}
