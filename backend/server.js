import express from 'express';
import mysql from 'mysql2/promise';

const app = express();

// Pool = "bể kết nối": tái sử dụng kết nối DB thay vì mở/đóng mỗi request
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
});

app.use(express.json());    // cho phép đọc body dạng JSON
app.use(express.static('frontend'));    // phục vụ file HTML/CSS/JS trong thư mục frontend

//Endpoint kiểm tra sức khỏe hệ thống
app.get('/api/health', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT 1 AS ok');
        res.json({ server: 'ok', db: rows[0].ok === 1 ? 'ok' : 'fail' });
    } catch (err) {
        res.status(500).json({ server: 'ok', db: 'down', error: err.message });
    }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
    console.log(`CineGo is running at http://localhost:${port}`);
});