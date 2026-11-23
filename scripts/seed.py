"""Reset the database and generate mock data for CineGo.

Run from the project root:  python scripts/seed.py
WARNING: this script drops all tables and recreates them.
"""
import os
import random
import sys
import datetime as dt
from pathlib import Path

import pymysql
from dotenv import load_dotenv

# Windows console defaults to cp1252, which cannot print Vietnamese text
sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

random.seed(42)  # fixed seed: every run produces the same dataset

# ----------------------------------------------------------------------
# 1. SAMPLE DATA (movies and cinemas are fictional; can be replaced with TMDB later)
# ----------------------------------------------------------------------
TODAY = dt.date.today()

GENRES = ["Hành động", "Hài", "Kinh dị", "Tình cảm", "Hoạt hình",
          "Khoa học viễn tưởng", "Gia đình", "Tâm lý", "Phiêu lưu"]

# release: days relative to today (negative = already released, positive = upcoming)
# premium: movie worth watching in IMAX/4DX/3D auditoriums
MOVIES = [
    dict(title="Hẻm Số 9", language="Tiếng Việt", dur=98, rating="T16", release=-10,
         premium=False, genres=["Kinh dị"],
         synopsis="Một nhóm bạn thuê trọ trong con hẻm cụt và dần phát hiện số 9 không có trên bất kỳ bản đồ nào."),
    dict(title="Tuần Trăng Mật Của Bố Mẹ", language="Tiếng Việt", dur=104, rating="T13", release=-24,
         premium=False, genres=["Hài", "Gia đình"],
         synopsis="Hai đứa con tuổi teen bí mật đi theo chuyến trăng mật thứ hai của bố mẹ."),
    dict(title="Vùng Đất Sao Băng", language="Tiếng Anh", dur=142, rating="T13", release=-7,
         premium=True, genres=["Khoa học viễn tưởng", "Phiêu lưu"],
         synopsis="Phi hành đoàn cuối cùng của trạm Aster tìm đường về Trái Đất qua một vùng sao băng bất thường."),
    dict(title="Mưa Qua Phố Cổ", language="Tiếng Việt", dur=112, rating="T16", release=-3,
         premium=False, genres=["Tình cảm", "Tâm lý"],
         synopsis="Cô gái dịch giả và chàng thợ sửa đồng hồ gặp nhau mỗi chiều mưa ở một con phố Hà Nội."),
    dict(title="Biệt Đội Gấu Bông", language="Tiếng Anh", dur=94, rating="P", release=-17,
         premium=False, genres=["Hoạt hình", "Gia đình"],
         synopsis="Những chú gấu bông bị bỏ quên lập đội giải cứu đồng đội khỏi kho đồ chơi cũ."),
    dict(title="Đường Đua Cuối Cùng", language="Tiếng Anh", dur=128, rating="T16", release=-1,
         premium=True, genres=["Hành động"],
         synopsis="Tay đua giải nghệ buộc phải trở lại đường đua ngầm để cứu em trai."),
    dict(title="Chuyến Tàu Đêm", language="Tiếng Hàn", dur=118, rating="T18", release=-14,
         premium=False, genres=["Tâm lý", "Kinh dị"],
         synopsis="Mười hai hành khách trên chuyến tàu đêm nhận ra có một người trong số họ không có vé."),
    dict(title="Mùa Hè Của Mèo", language="Tiếng Nhật", dur=101, rating="K", release=-31,
         premium=False, genres=["Hoạt hình", "Gia đình"],
         synopsis="Một chú mèo hoang đưa cậu bé nhút nhát đi khám phá thị trấn ven biển trong kỳ nghỉ hè."),
    dict(title="Chiến Binh Hải Vương", language="Tiếng Anh", dur=150, rating="T13", release=6,
         premium=True, genres=["Hành động", "Phiêu lưu"],
         synopsis="Cuộc chiến giành ngai vàng dưới đáy đại dương bước vào hồi quyết định."),
    dict(title="Đêm Giao Thừa Ở Sài Gòn", language="Tiếng Việt", dur=107, rating="K", release=20,
         premium=False, genres=["Hài", "Tình cảm"],
         synopsis="Ba câu chuyện tình đan xen trong một đêm giao thừa ở Sài Gòn."),
]

# (cinema name, brand, sample address, district, latitude, longitude, auditorium list)
CINEMAS = [
    ("Lumi Cinema Mỹ Đình", "Lumi", "Số 1 Đại lộ Thăng Long", "Nam Từ Liêm", 21.0287, 105.7787,
     [("Phòng 1", "standard"), ("Phòng 2", "standard"), ("Phòng 3", "standard")]),
    ("Sao Băng Cinema Cầu Giấy", "Sao Băng", "Số 100 Cầu Giấy", "Cầu Giấy", 21.0333, 105.7900,
     [("Phòng 1", "standard"), ("Phòng 2", "standard"), ("Phòng 3", "4dx")]),
    ("Phố Cổ Cinema", "Phố Cổ", "Số 20 Hàng Bài", "Hoàn Kiếm", 21.0245, 105.8520,
     [("Phòng A", "standard"), ("Phòng B", "standard")]),
    ("Aurora Cinema Hà Đông", "Aurora", "Số 5 Quang Trung", "Hà Đông", 20.9600, 105.7680,
     [("Phòng 1", "standard"), ("Phòng 2", "standard"), ("Phòng 3", "standard")]),
    ("Lumi IMAX Long Biên", "Lumi", "Số 8 Nguyễn Văn Cừ", "Long Biên", 21.0450, 105.8900,
     [("Phòng 1", "standard"), ("Phòng 2", "standard"), ("IMAX", "imax")]),
]

ROW_LABELS = "ABCDEFGHIJ"
VIP_ROWS = set("EFGH")  # middle rows are VIP seats

# ----------------------------------------------------------------------
# 2. UTILITY FUNCTIONS
# ----------------------------------------------------------------------
def connect():
    return pymysql.connect(
        host=os.environ["DB_HOST"],
        port=int(os.environ["DB_PORT"]),
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        database=os.environ["DB_NAME"],
        charset="utf8mb4",
        autocommit=False,
    )


def run_schema(cur):
    sql = (ROOT / "database" / "schema.sql").read_text(encoding="utf-8")
    for stmt in sql.split(";"):
        if stmt.strip():
            cur.execute(stmt)


def ceil_to_5_min(t: dt.datetime) -> dt.datetime:
    t = t.replace(second=0, microsecond=0)
    return t + dt.timedelta(minutes=(-t.minute) % 5)


def ticket_price(screen_type, fmt, start: dt.datetime) -> int:
    base = {"standard": 85_000, "imax": 150_000, "4dx": 170_000}[screen_type]
    if fmt == "3D":
        base += 20_000
    if start.hour < 12:        # morning shows are cheaper
        base *= 0.85
    if start.weekday() >= 4:   # Friday, Saturday, Sunday are more expensive
        base += 10_000
    return int(round(base / 1000)) * 1000


# ----------------------------------------------------------------------
# 3. DATA GENERATION STEPS
# ----------------------------------------------------------------------
def seed_movies(cur):
    genre_ids = {}
    for name in GENRES:
        cur.execute("INSERT INTO genres (name) VALUES (%s)", (name,))
        genre_ids[name] = cur.lastrowid

    movies = []
    for m in MOVIES:
        release = TODAY + dt.timedelta(days=m["release"])
        cur.execute(
            """INSERT INTO movies (title, synopsis, duration_min, release_date, age_rating, language)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (m["title"], m["synopsis"], m["dur"], release, m["rating"], m["language"]),
        )
        movie_id = cur.lastrowid
        for g in m["genres"]:
            cur.execute("INSERT INTO movie_genres (movie_id, genre_id) VALUES (%s, %s)",
                        (movie_id, genre_ids[g]))
        movies.append({**m, "id": movie_id, "release_date": release})
    return movies


def seed_cinemas(cur):
    auditoriums = []
    for name, brand, addr, district, lat, lng, rooms in CINEMAS:
        cur.execute(
            """INSERT INTO cinemas (name, brand, address, district, city, latitude, longitude)
               VALUES (%s, %s, %s, %s, 'Hà Nội', %s, %s)""",
            (name, brand, addr, district, lat, lng),
        )
        cinema_id = cur.lastrowid
        for room_name, screen_type in rooms:
            cur.execute(
                "INSERT INTO auditoriums (cinema_id, name, screen_type) VALUES (%s, %s, %s)",
                (cinema_id, room_name, screen_type),
            )
            aud_id = cur.lastrowid
            seats_per_row = random.choice([10, 12, 14])
            seat_rows = [
                (aud_id, row, n, "vip" if row in VIP_ROWS else "standard")
                for row in ROW_LABELS
                for n in range(1, seats_per_row + 1)
            ]
            cur.executemany(
                """INSERT INTO seats (auditorium_id, row_label, seat_number, seat_type)
                   VALUES (%s, %s, %s, %s)""",
                seat_rows,
            )
            auditoriums.append({"id": aud_id, "screen_type": screen_type})
    return auditoriums


def pick_audio(movie):
    if movie["language"] == "Tiếng Việt":
        return "original"
    return random.choices(["subtitled", "dubbed"], weights=[65, 35])[0]


def seed_showtimes(cur, movies, auditoriums, days=7):
    now_showing = [m for m in movies if m["release_date"] <= TODAY]
    rows = []
    for aud in auditoriums:
        # IMAX/4DX auditoriums only screen "premium" movies
        pool = [m for m in now_showing if aud["screen_type"] == "standard" or m["premium"]]
        weights = [3 if (TODAY - m["release_date"]).days <= 14 else 1 for m in pool]

        for d in range(days):
            day = TODAY + dt.timedelta(days=d)
            closing = dt.datetime.combine(day, dt.time(23, 0))
            start = dt.datetime.combine(day, dt.time(9, 0)) + dt.timedelta(minutes=random.choice([0, 15, 30]))
            while start.hour < 23:
                movie = random.choices(pool, weights=weights)[0]
                if aud["screen_type"] == "imax":
                    fmt = "IMAX"
                elif aud["screen_type"] == "4dx":
                    fmt = "4DX"
                else:
                    fmt = "3D" if movie["premium"] and random.random() < 0.3 else "2D"

                end = start + dt.timedelta(minutes=movie["dur"] + 15)  # +15 min for ads and trailers
                if end > closing:  # showtime must end before closing time
                    break
                rows.append((movie["id"], aud["id"], start, end, fmt, pick_audio(movie),
                             ticket_price(aud["screen_type"], fmt, start)))
                start = ceil_to_5_min(end + dt.timedelta(minutes=15))  # 15 min for room cleaning

    cur.executemany(
        """INSERT INTO showtimes (movie_id, auditorium_id, starts_at, ends_at, format, audio, price_vnd)
           VALUES (%s, %s, %s, %s, %s, %s, %s)""",
        rows,
    )
    return len(rows)


def main():
    conn = connect()
    try:
        with conn.cursor() as cur:
            run_schema(cur)
            movies = seed_movies(cur)
            auditoriums = seed_cinemas(cur)
            n = seed_showtimes(cur, movies, auditoriums)
        conn.commit()  # only commit if every step succeeded
        print(f"Done: {len(movies)} movies, {len(CINEMAS)} cinemas, {len(auditoriums)} auditoriums, {n} showtimes.")
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()