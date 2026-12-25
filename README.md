# 糊塗魔學徒

看得到別人的咒語石，就是看不到自己的。2～5 人的網頁連線推理桌遊，可單機打電腦、開房間邀朋友、即時語音聊天。

## 試跑

```
npm start     # 開 http://localhost:8080
npm test      # 規則引擎測試
```

線上版：<https://gary09227-lang.github.io/hutu-moxuetu/>（GitHub Pages，推上 `main` 就會自動更新）

純靜態網站，沒有建置步驟。部署時把 `docs/` 放到任何支援 HTTPS 的靜態主機即可（麥克風需要 HTTPS）。`docs/_headers` 是 Netlify／Cloudflare Pages 會讀取的安全性標頭；其他平台需自行設定。

## 結構

| 檔案 | 用途 |
| --- | --- |
| `docs/js/engine.js` | 規則引擎與電腦對手 |
| `docs/js/net.js` | 連線與語音（PeerJS／WebRTC，另支援 claude.ai 試玩頁） |
| `docs/js/fx.js` | 特效與音效 |
| `docs/js/app.js` | 房主流程與畫面 |

## 連線與隱私

- 房主的瀏覽器負責執行規則，其他人只收到自己該看到的資訊，看不到自己的石頭。房主的電腦握有完整牌局，因此適合和信任的朋友玩。
- 配對使用公開的 PeerJS 雲端服務，遊戲資料與語音走 WebRTC 加密連線，直連時玩家彼此可得知對方 IP，連不上時會經由 PeerJS 的中繼伺服器。
- 房號為 5 位數字，不是密碼。知道房號的人就能加入空位。
- 不收集帳號，沒有自己的伺服器或資料庫，也不錄音。名字與偏好設定只存在玩家自己的瀏覽器。

## 授權與致謝

非官方的愛好者作品，玩法參考桌遊 Abraca...What?（出包魔法師），與原出版社無關。`docs/peerjs.min.js` 為 [PeerJS](https://peerjs.com) 1.5.5，採 MIT 授權。
