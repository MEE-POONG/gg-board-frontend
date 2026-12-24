# G&G BOARD Club

หน้าเว็บผู้เล่นอยู่ที่ `/play` และเป็นหน้าหลักของโปรเจกต์นี้ ใช้ Node.js 24 ขึ้นไป

## รันในเครื่อง

เปิด backoffice ที่พอร์ต 3005

```powershell
cd C:\gg-board-backoffice
npm ci
npm run dev
```

จากอีก terminal เปิดเว็บผู้เล่นที่พอร์ต 20003

```powershell
cd C:\gg-board-frontend
npm ci
npm run dev
```

เปิด [หน้าเล่นเกม](http://localhost:20003/play) หรือ [หน้าหลังบ้าน](http://localhost:3005/admin) ตามบัญชีที่ต้องการใช้ ตั้งฐานข้อมูลของ backoffice ตามคู่มือของโปรเจกต์นั้นและปิด `GG_DEMO_MODE` สำหรับบริการที่หน้าผู้เล่นเรียกใช้

## รันด้วย Docker

วาง `gg-board-frontend` กับ `gg-board-backoffice` ไว้ในโฟลเดอร์แม่เดียวกัน จัดเตรียม `.env.deploy` ตามคู่มือหลังบ้าน แล้วรันจากโฟลเดอร์หลังบ้าน

```powershell
docker compose -f compose.yaml -f ../gg-board-frontend/compose.frontend.yaml up -d --build
```

เปิด [หน้าบ้านพอร์ต 20003](http://localhost:20003/play) และ [หลังบ้านพอร์ต 3005](http://localhost:3005/admin) หน้าบ้านเรียก API และ Socket.IO ผ่าน `http://app:3005` บนเครือข่าย Compose ส่วน [สถานะหน้าบ้าน](http://localhost:20003/healthz) กับ [ความพร้อมของหลังบ้าน](http://localhost:3005/api/health/ready) ตรวจคนละบริการ

ค่าเริ่มต้นเผยแพร่ทั้งสองพอร์ตบน loopback สำหรับใช้บนเครื่องเดียวกัน ถ้าอยู่หลัง reverse proxy ให้ตั้ง `GG_PLAYER_ORIGIN` และ `GG_ADMIN_ORIGIN` เป็น origin ที่ผู้ใช้เปิดจริง

ถ้าจะ build เฉพาะหน้าบ้าน ให้รัน `docker build -t gg-board-frontend .` จากโฟลเดอร์หน้าบ้าน หลังบ้านต้องเข้าถึงได้จาก container ที่ `http://host.docker.internal:3005` หรือกำหนดปลายทางด้วย `--build-arg GG_BACKEND_URL=...` แล้วเปิด container ด้วย `docker run --rm -p 127.0.0.1:20003:20003 gg-board-frontend`

ถ้ารันหลังบ้านบน Windows โดยตรง ให้ตั้ง `PLAYER_ORIGIN=http://localhost:20003` ใน environment ของหลังบ้านก่อนเริ่ม เพื่อให้ origin ของบัญชีผู้เล่นและ Socket.IO ตรงกับหน้าบ้าน

## การเชื่อมต่อ

- `GET /api/public/catalog` ส่งเกมที่เปิดให้เล่น รูปปก หมวดหมู่ และ URL ของหน้าจอเกม เว็บผู้เล่นใช้ข้อมูลชุดนี้กับการค้นหา ตัวกรอง และการเลือกเกม
- Frontend ส่งคำขอบัญชีผู้เล่น การดาวน์โหลด และ Socket.IO ผ่าน origin เดียวกับหน้าเว็บไปยัง backoffice เมื่อเข้าห้องหรือเปิดหน้าตั้งค่าเกม จะโหลดหน้าจอจาก backoffice ที่ URL ในแค็ตตาล็อก
- `GG_BACKEND_URL` คือ origin ที่เซิร์ฟเวอร์ frontend ใช้เข้าถึง backoffice ค่าเริ่มต้น `http://127.0.0.1:3005` ส่วน `GG_ADMIN_ORIGIN` คือ origin ที่เบราว์เซอร์ใช้เปิดหลังบ้าน ค่าเริ่มต้น `http://localhost:3005`
- สำหรับ production ตั้งตัวแปรสองตัวนี้ตามระบบจริง **ก่อน** `npm run build` แล้วเปิด frontend ด้วย `npm start` ตั้ง `PLAYER_ORIGIN` ใน backoffice ให้ตรงกับ HTTPS origin ของ frontend และให้ reverse proxy รองรับ HTTP และ WebSocket หากเปิด Google Login ให้ลงทะเบียน `/api/auth/google/callback` สำหรับทั้งสอง origin
- หน้าผู้เล่นแสดงแพ็กเกจและเปิด PromptPay หรือบัตรเมื่อ Backoffice ยืนยันว่ากระเป๋าและการชำระ Production พร้อมใช้งาน Backoffice ใช้ `ME_COIN_GAME_WALLET_MODE=live`, `ME_COIN_GAME_ECONOMY_MODE=live` และคีย์ของ `GG_BOARD_LIVE`
- `PLAYER_ORIGIN` ของ Backoffice ต้องตรงกับโดเมนที่ลงทะเบียนกับ Me Coin หน้ากระเป๋าตรวจผลจาก Me Coin ก่อนอัปเดตยอด เมื่อพักการรับชำระและทะเบียนยังเปิดอยู่ ผู้เล่นยังดูสถานะรายการเดิมได้
