package cloudauth

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path"
	"strconv"
	"strings"
	"time"
)

type File struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	Directory bool   `json:"isDir"`
	Size      int64  `json:"size"`
	Modified  int64  `json:"modTime"`
	id        string
	pick      string
}

func (client Client) data(ctx context.Context, method, target, access string, payload any, result any) error {
	var body io.Reader
	contentType := "application/json"
	if form, ok := payload.(url.Values); ok {
		body = strings.NewReader(form.Encode())
		contentType = "application/x-www-form-urlencoded"
	} else if payload != nil {
		raw, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		body = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, target, body)
	if err != nil {
		return err
	}
	if access != "" {
		req.Header.Set("Authorization", "Bearer "+access)
	}
	if req.URL.Hostname() == "proapi.115.com" {
		// 115 can bind its download URL to the User-Agent used to request it.
		req.Header.Set("User-Agent", "BookStark-CloudDrive/1.0")
	}
	if payload != nil {
		req.Header.Set("Content-Type", contentType)
	}
	httpClient := client.HTTP
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second, CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }}
	}
	response, err := httpClient.Do(req)
	if err != nil {
		return errors.New("无法连接网盘服务")
	}
	defer response.Body.Close()
	if response.StatusCode == http.StatusUnauthorized {
		return ErrReauthorize
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("网盘拒绝读取目录（HTTP %d）", response.StatusCode)
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 4<<20)).Decode(result); err != nil {
		return errors.New("网盘目录响应格式无效")
	}
	return nil
}

const aliyunAPI = "https://openapi.alipan.com"
const baiduFiles = "https://pan.baidu.com/rest/2.0/xpan/file"

func managedGraph(id string) string {
	if id == "onedrive-china" {
		return "https://microsoftgraph.chinacloudapi.cn"
	}
	return "https://graph.microsoft.com"
}

// CheckRoot uses the same permissions and endpoints as the file browser.
func (client Client) CheckRoot(ctx context.Context, provider, access string) error {
	switch provider {
	case "gdrive":
		q := url.Values{"q": {"'root' in parents and trashed = false"}, "fields": {"files(id)"}, "pageSize": {"1"}}
		var result struct{ Files *[]struct{ ID string } }
		err := client.data(ctx, http.MethodGet, "https://www.googleapis.com/drive/v3/files?"+q.Encode(), access, nil, &result)
		if err == nil && result.Files == nil {
			return errors.New("Google Drive 未返回文件列表")
		}
		return err
	case "onedrive", "onedrive-china":
		var result struct{ Value *[]struct{ ID string } }
		err := client.data(ctx, http.MethodGet, managedGraph(provider)+"/v1.0/me/drive/root/children?$top=1&$select=id", access, nil, &result)
		if err == nil && result.Value == nil {
			return errors.New("OneDrive 未返回文件列表")
		}
		return err
	default:
		_, err := client.List(ctx, provider, access, "/")
		return err
	}
}

func normalizedPath(raw string) (string, error) {
	if len(raw) > 4096 || strings.ContainsAny(raw, "\x00\\") {
		return "", errors.New("无效的网盘路径")
	}
	for part := range strings.SplitSeq(raw, "/") {
		if part == ".." || part == "." {
			return "", errors.New("无效的网盘路径")
		}
	}
	return path.Clean("/" + strings.TrimPrefix(raw, "/")), nil
}

func (client Client) List(ctx context.Context, provider, access, raw string) ([]File, error) {
	location, err := normalizedPath(raw)
	if err != nil {
		return nil, err
	}
	if provider == "baidu" {
		return client.baiduList(ctx, access, location)
	}
	current, parent, drive := "/", "0", ""
	if provider == "aliyun" {
		var result struct {
			Default  string `json:"default_drive_id"`
			Resource string `json:"resource_drive_id"`
			Backup   string `json:"backup_drive_id"`
		}
		if err := client.data(ctx, http.MethodPost, aliyunAPI+"/adrive/v1.0/user/getDriveInfo", access, map[string]string{}, &result); err != nil {
			return nil, err
		}
		drive = result.Default
		if drive == "" {
			drive = result.Resource
		}
		if drive == "" {
			drive = result.Backup
		}
		if drive == "" {
			return nil, errors.New("当前授权无法读取阿里云盘")
		}
		parent = "root"
	}
	if provider != "115" && provider != "aliyun" {
		return nil, errors.New("未知的网盘服务")
	}
	list := func() ([]File, error) {
		if provider == "115" {
			return client.disk115List(ctx, access, current, parent)
		}
		return client.aliyunList(ctx, access, current, drive, parent)
	}
	for part := range strings.SplitSeq(strings.Trim(location, "/"), "/") {
		if part == "" {
			continue
		}
		files, err := list()
		if err != nil {
			return nil, err
		}
		found := false
		for _, file := range files {
			if file.Directory && file.Name == part {
				parent, current = file.id, file.Path
				found = true
				break
			}
		}
		if !found {
			return nil, errors.New("找不到网盘目录")
		}
	}
	return list()
}

func (client Client) baiduList(ctx context.Context, access, location string) ([]File, error) {
	const pageSize = 1000
	files := []File{}
	for page := 0; page < 100; page++ {
		query := url.Values{"method": {"list"}, "access_token": {access}, "dir": {location}, "start": {strconv.Itoa(page * pageSize)}, "limit": {strconv.Itoa(pageSize)}}
		var result struct {
			Errno int `json:"errno"`
			List  *[]struct {
				Name     string `json:"server_filename"`
				ID       int64  `json:"fs_id"`
				Dir      int    `json:"isdir"`
				Size     int64  `json:"size"`
				Modified int64  `json:"server_mtime"`
			} `json:"list"`
		}
		if err := client.data(ctx, http.MethodGet, baiduFiles+"?"+query.Encode(), "", nil, &result); err != nil {
			return nil, err
		}
		if result.Errno == -6 || result.Errno == 110 || result.Errno == 111 {
			return nil, ErrReauthorize
		}
		if result.Errno != 0 || result.List == nil {
			return nil, fmt.Errorf("百度网盘拒绝读取目录（%d）", result.Errno)
		}
		items := *result.List
		for _, row := range items {
			if validFileName(row.Name) {
				files = append(files, File{Name: row.Name, Path: path.Join(location, row.Name), Directory: row.Dir == 1, Size: row.Size, Modified: row.Modified, id: strconv.FormatInt(row.ID, 10)})
			}
		}
		if len(items) < pageSize {
			return files, nil
		}
	}
	return nil, errors.New("百度网盘目录超出本工具可展示范围")
}

type apiValue string

func (v *apiValue) UnmarshalJSON(raw []byte) error {
	if len(raw) > 0 && raw[0] == '"' {
		var value string
		if err := json.Unmarshal(raw, &value); err != nil {
			return err
		}
		*v = apiValue(value)
	} else {
		*v = apiValue(raw)
	}
	return nil
}
func (v apiValue) number() int64 { result, _ := strconv.ParseInt(string(v), 10, 64); return result }

func (client Client) disk115List(ctx context.Context, access, location, folder string) ([]File, error) {
	const pageSize = 1000
	files := []File{}
	for page := 0; page < 100; page++ {
		query := url.Values{"cid": {folder}, "offset": {strconv.Itoa(page * pageSize)}, "limit": {strconv.Itoa(pageSize)}, "show_dir": {"1"}}
		var result struct {
			State json.RawMessage `json:"state"`
			Code  apiValue        `json:"code"`
			Count apiValue        `json:"count"`
			Data  *[]struct {
				Category apiValue `json:"fc"`
				ID       apiValue `json:"fid"`
				Folder   apiValue `json:"cid"`
				Name     string   `json:"fn"`
				Size     apiValue `json:"fs"`
				Modified apiValue `json:"upt"`
				Pick     string   `json:"pc"`
			} `json:"data"`
		}
		if err := client.data(ctx, http.MethodGet, "https://proapi.115.com/open/ufile/files?"+query.Encode(), access, nil, &result); err != nil {
			return nil, err
		}
		if result.Code == "40140116" || result.Code == "40140119" || result.Code == "40140120" || result.Code == "40140137" {
			return nil, ErrReauthorize
		}
		if !successful115(result.State) || result.Data == nil {
			return nil, errors.New("115 拒绝读取目录")
		}
		rows := *result.Data
		for _, row := range rows {
			if !validFileName(row.Name) {
				continue
			}
			isDir := row.Category == "0" || (row.ID == "" && row.Folder != "")
			id := row.ID
			if isDir && id == "" {
				id = row.Folder
			}
			files = append(files, File{Name: row.Name, Path: path.Join(location, row.Name), Directory: isDir, Size: row.Size.number(), Modified: row.Modified.number(), id: string(id), pick: row.Pick})
		}
		if len(rows) == 0 || len(rows) < pageSize || (result.Count != "" && int64(page*pageSize+len(rows)) >= result.Count.number()) {
			return files, nil
		}
	}
	return nil, errors.New("115 目录超出本工具可展示范围")
}

func (client Client) aliyunList(ctx context.Context, access, location, drive, folder string) ([]File, error) {
	files := []File{}
	marker := ""
	for page := 0; page < 100; page++ {
		args := map[string]any{"drive_id": drive, "parent_file_id": folder, "marker": marker, "limit": 200}
		var result struct {
			Marker string `json:"next_marker"`
			Items  *[]struct {
				ID       string    `json:"file_id"`
				Type     string    `json:"type"`
				Name     string    `json:"name"`
				Size     int64     `json:"size"`
				Modified time.Time `json:"updated_at"`
			} `json:"items"`
		}
		if err := client.data(ctx, http.MethodPost, aliyunAPI+"/adrive/v1.0/openFile/list", access, args, &result); err != nil {
			return nil, err
		}
		if result.Items == nil {
			return nil, errors.New("阿里云盘未返回文件列表")
		}
		for _, row := range *result.Items {
			if validFileName(row.Name) {
				var modified int64
				if !row.Modified.IsZero() {
					modified = row.Modified.Unix()
				}
				files = append(files, File{Name: row.Name, Path: path.Join(location, row.Name), Directory: row.Type == "folder", Size: row.Size, Modified: modified, id: row.ID, pick: drive})
			}
		}
		if result.Marker == "" {
			return files, nil
		}
		if result.Marker == marker {
			return nil, errors.New("阿里云盘返回了无效的分页标记")
		}
		marker = result.Marker
	}
	return nil, errors.New("阿里云盘目录超出本工具可展示范围")
}

func validFileName(name string) bool {
	return name != "" && name != "." && name != ".." && !strings.ContainsAny(name, "/\\\x00")
}

type Download struct {
	URL  string `json:"url"`
	Size int64  `json:"size"`
}

func (client Client) Download(ctx context.Context, provider, access, raw string) (Download, error) {
	name, err := normalizedPath(raw)
	if err != nil || name == "/" {
		return Download{}, errors.New("请输入文件路径")
	}
	items, err := client.List(ctx, provider, access, path.Dir(name))
	if err != nil {
		return Download{}, err
	}
	var file File
	for _, item := range items {
		if item.Path == name && !item.Directory {
			file = item
			break
		}
	}
	if file.Path == "" {
		return Download{}, errors.New("找不到网盘文件")
	}
	var link string
	switch provider {
	case "aliyun":
		var reply struct {
			URL string `json:"url"`
		}
		args := map[string]string{"drive_id": file.pick, "file_id": file.id}
		if err := client.data(ctx, http.MethodPost, aliyunAPI+"/adrive/v1.0/openFile/getDownloadUrl", access, args, &reply); err != nil {
			return Download{}, err
		}
		link = reply.URL
	case "115":
		var result struct {
			State json.RawMessage `json:"state"`
			Data  map[string]struct {
				URL struct {
					Value string `json:"url"`
				} `json:"url"`
			} `json:"data"`
		}
		args := url.Values{"pick_code": {file.pick}}
		if file.pick == "" {
			return Download{}, errors.New("115 文件缺少下载标识")
		}
		if err := client.data(ctx, http.MethodPost, "https://proapi.115.com/open/ufile/downurl", access, args, &result); err != nil {
			return Download{}, err
		}
		if successful115(result.State) {
			link = result.Data[file.id].URL.Value
			if link == "" && len(result.Data) == 1 {
				for _, row := range result.Data {
					link = row.URL.Value
				}
			}
		}
	case "baidu":
		q := url.Values{"method": {"filemetas"}, "access_token": {access}, "fsids": {"[" + file.id + "]"}, "dlink": {"1"}}
		var result struct {
			Errno int `json:"errno"`
			List  []struct {
				Link string `json:"dlink"`
			} `json:"list"`
		}
		if err := client.data(ctx, http.MethodGet, "https://pan.baidu.com/rest/2.0/xpan/multimedia?"+q.Encode(), "", nil, &result); err != nil {
			return Download{}, err
		}
		if result.Errno == 0 && len(result.List) == 1 {
			target, err := url.Parse(result.List[0].Link)
			if err == nil && validDownloadURL(provider, target) {
				q := target.Query()
				q.Set("access_token", access)
				target.RawQuery = q.Encode()
				link = target.String()
			}
		}
	}
	target, err := url.Parse(link)
	if err != nil || !validDownloadURL(provider, target) {
		return Download{}, errors.New("网盘没有提供有效的下载链接")
	}
	return Download{URL: target.String(), Size: file.Size}, nil
}

func validDownloadURL(provider string, target *url.URL) bool {
	if target.Scheme != "https" || target.User != nil || target.Port() != "" && target.Port() != "443" {
		return false
	}
	domains := map[string][]string{
		"115":    {"115.com", "115cdn.com", "anxia.com"},
		"aliyun": {"alipan.com", "aliyundrive.com", "aliyundrive.net", "aliyuncs.com", "aliyundrive.cloud"},
		"baidu":  {"baidu.com", "baidupcs.com"},
	}
	host := strings.ToLower(target.Hostname())
	for _, domain := range domains[provider] {
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return true
		}
	}
	return false
}
