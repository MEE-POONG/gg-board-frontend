# G&G BOARD Club

หน้าเว็บผู้เล่นอยู่ที่ `/play` และเป็นหน้าหลักของโปรเจกต์นี้ ใช้ Node.js 24 ขึ้นไป

## รันในเครื่อง

เปิด backoffice ที่พอร์ต 3005

```powershell
cd C:\gg-board-backoffice
npm ci
npm run dev
```

จากอีก terminal เปิดเว็บผู้เล่นที่พอร์ต 3000

```powershell
cd C:\gg-board-frontend
npm ci
npm run dev
```

เปิด [หน้าเล่นเกม](http://localhost:3000/play) หรือ [หน้าหลังบ้าน](http://localhost:3005/admin) ตามบัญชีที่ต้องการใช้ ตั้งฐานข้อมูลของ backoffice ตามคู่มือของโปรเจกต์นั้น หากต้องการทดลองในเครื่อง ให้รัน backoffice ด้วย `GG_DEMO_MODE=true`

## การเชื่อมต่อ

- `GET /api/public/catalog` ส่งเกมที่เปิดให้เล่น รูปปก หมวดหมู่ และ URL ของหน้าจอเกม เว็บผู้เล่นใช้ข้อมูลชุดนี้กับการค้นหา ตัวกรอง และการเลือกเกม
- Frontend ส่งคำขอบัญชีผู้เล่น การดาวน์โหลด และ Socket.IO ผ่าน origin เดียวกับหน้าเว็บไปยัง backoffice เมื่อเข้าห้องหรือเปิดหน้าตั้งค่าเกม จะโหลดหน้าจอจาก backoffice ที่ URL ในแค็ตตาล็อก
- `GG_BACKEND_URL` คือ origin ที่เซิร์ฟเวอร์ frontend ใช้เข้าถึง backoffice ค่าเริ่มต้น `http://127.0.0.1:3005` ส่วน `GG_ADMIN_ORIGIN` คือ origin ที่เบราว์เซอร์ใช้เปิดหลังบ้าน ค่าเริ่มต้น `http://localhost:3005`
- สำหรับ production ตั้งตัวแปรสองตัวนี้ตามระบบจริง **ก่อน** `npm run build` แล้วเปิด frontend ด้วย `npm start` ตั้ง `PLAYER_ORIGIN` ใน backoffice ให้ตรงกับ HTTPS origin ของ frontend และให้ reverse proxy รองรับ HTTP และ WebSocket หากเปิด Google Login ให้ลงทะเบียน `/api/auth/google/callback` สำหรับทั้งสอง origin
