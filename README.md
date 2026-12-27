# THSR Runner 2 · 高鐵快填

Windows 上的非官方台灣高鐵訂票表單助手。可預約開啟訂票頁，填入單程行程及一位聯絡人的資料。請自行輸入驗證碼、查詢、選車、確認條款、訂票及付款。程式不保證有座位或訂票成功。

Windows form assistant for Taiwan High Speed Rail. Run `Check.cmd` for a local rehearsal or `Start.cmd` to configure a trip. You control verification, train selection, submission and payment.

## 第一次使用

1. 下載並完整解壓縮專案，在可寫入的資料夾中執行。請先安裝 Microsoft Edge 或 Google Chrome，並保留命令視窗。
2. 雙擊 **Check.cmd**。啟動器會檢查 Node.js 20 以上版本及 npm。缺少時會嘗試透過 WinGet 安裝 Node.js LTS，Windows 可能要求您確認。若無法自動安裝，請從 [Node.js 官網](https://nodejs.org/en/download) 安裝含 npm 的 LTS 版本，再重新開啟。
3. 首次安裝需要網路。啟動器會檢查本機套件，缺少套件或固定版本不符時，有鎖定檔就執行 `npm ci`，否則執行 `npm install`。安裝完成後，瀏覽器測試只用本機範例，看到 `PASS` 代表演練通過。
4. 雙擊 **Start.cmd** 開啟設定頁。程式優先使用 Edge，失敗時改用 Chrome。`setup.invalid` 和 `rehearsal.invalid` 是程式提供的本機頁面。按「用範例資料演練」，關閉模擬提示，在驗證欄輸入任意文字，按下一步檢查聯絡資料。

## 設定行程

- 選擇出發站、到達站、日期、半小時時段、車廂及全票張數。填入一位聯絡人的台灣身分證字號、手機與選填的電子郵件。其他票種、護照、會員和額外旅客資料請手動處理。
- 選擇立即開啟、指定台灣時間或倒數秒數，再按「開始」。排程時間是開啟[高鐵訂票頁](https://irs.thsrc.com.tw/IMINT?locale=tw)的時間。請保持電腦清醒、網路連線和系統時鐘準確。
- 預設會等您閱讀官網的個人資料使用說明。若您已了解並同意 Cookie 分析與追蹤，可勾選本次代按選項。此選項只會嘗試一次，不會儲存，也不代表同意訂票條款。
- 關閉提示後請核對日期、時段及張數。自行輸入驗證碼並選車。到聯絡資料頁後，程式只會嘗試填入可辨識的空白欄位。請核對證號、手機、車次及金額後自行送出。關閉設定頁也會關閉訂票分頁。

## 隱私與儲存

預設不儲存行程。選用加密存檔時，請設定至少 12 個字元的獨立密碼。程式以 scrypt 和 AES-256-GCM 將行程與聯絡人儲存在 `%LOCALAPPDATA%\THSR-Runner\profile.enc`。不儲存密碼或啟動時間，忘記密碼無法復原。刪除存檔不會清除已填入的表單。網站可在送出前讀取欄位，請勿使用共用電腦。

正式模式的驗證圖片快照只保留在記憶體中，不寫入 PNG 檔。按「重新辨識目前頁面」會清除快照並重新檢查表單。停止時會釋放快照參照。

## 疑難排解

| 狀況 | 處理方式 |
| --- | --- |
| 只開啟網頁，沒有填寫 | 先關閉網站提示，確認在原分頁的繁體中文訂票表單，回設定頁按「重新辨識目前頁面」。仍未成功時請手動填寫。 |
| 命令視窗顯示 `[Inspect Error]` | 保留第一則錯誤訊息，回報前移除個資、密碼及工作階段資訊。 |
| 安裝失敗 | 在專案資料夾開啟命令提示字元，檢查 `node -v` 和 `npm -v`，再執行 `Start.cmd --deps-only`。 |
| 日期不符 | 手動選擇正確年月日。官網改版或自訂控制項可能影響辨識。 |

## 開發與測試

| 指令 | 用途 |
| --- | --- |
| `Start.cmd --deps-only` | 檢查工具並視需要安裝相依套件，不開啟瀏覽器 |
| `npm test` | 測試排程、行程驗證、加密存檔、模擬表單與記憶體快照 |
| `Check.cmd` | 以本機範例測試瀏覽器、取消排程、行程及聯絡資料填寫 |

請一併提交 `package.json` 與 `package-lock.json`，不要提交 `node_modules` 或個人資料。

## References
Design reference https://github.com/bouob/tickets_hunter and its guide/settings-guide.md. Historical field naming examples https://gist.github.com/s25g5d4/bb0f378a95f5097fe14d1965dc0424ac and https://gist.github.com/alextwl/977e184631630d69c3d1ec94469e720a. These historical examples do not establish current compatibility.
