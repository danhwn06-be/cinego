-- Drop child tables first, then parent tables (due to foreign keys)
DROP TABLE IF EXISTS seat_holds;
DROP TABLE IF EXISTS showtimes;
DROP TABLE IF EXISTS seats;
DROP TABLE IF EXISTS auditoriums;
DROP TABLE IF EXISTS cinemas;
DROP TABLE IF EXISTS movie_genres;
DROP TABLE IF EXISTS movies;
DROP TABLE IF EXISTS genres;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email           VARCHAR(254) NOT NULL,
  password_hash   VARCHAR(100) NOT NULL,
  display_name    VARCHAR(60) NOT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE movies (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title         VARCHAR(200) NOT NULL,
  synopsis      TEXT NOT NULL,
  duration_min  SMALLINT UNSIGNED NOT NULL,
  release_date  DATE NOT NULL,
  age_rating    ENUM('P','K','T13','T16','T18') NOT NULL,
  language      VARCHAR(40) NOT NULL,
  poster_url    VARCHAR(500) NULL,
  trailer_url   VARCHAR(500) NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_movies_release (release_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE genres (
  id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name  VARCHAR(60) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_genres_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Join table for the many-to-many relationship between movies and genres
CREATE TABLE movie_genres (
  movie_id  INT UNSIGNED NOT NULL,
  genre_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (movie_id, genre_id),
  CONSTRAINT fk_mg_movie FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
  CONSTRAINT fk_mg_genre FOREIGN KEY (genre_id) REFERENCES genres(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cinemas (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(150) NOT NULL,
  brand      VARCHAR(80) NOT NULL,
  address    VARCHAR(250) NOT NULL,
  district   VARCHAR(80) NOT NULL,
  city       VARCHAR(80) NOT NULL,
  latitude   DECIMAL(9,6) NOT NULL,
  longitude  DECIMAL(9,6) NOT NULL,
  PRIMARY KEY (id),
  INDEX idx_cinemas_city_district (city, district)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE auditoriums (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  cinema_id    INT UNSIGNED NOT NULL,
  name         VARCHAR(50) NOT NULL,
  screen_type  ENUM('standard','imax','4dx') NOT NULL DEFAULT 'standard',
  PRIMARY KEY (id),
  UNIQUE KEY uq_aud_cinema_name (cinema_id, name),
  CONSTRAINT fk_aud_cinema FOREIGN KEY (cinema_id) REFERENCES cinemas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE seats (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  auditorium_id  INT UNSIGNED NOT NULL,
  row_label      CHAR(1) NOT NULL,
  seat_number    TINYINT UNSIGNED NOT NULL,
  seat_type      ENUM('standard','vip') NOT NULL DEFAULT 'standard',
  PRIMARY KEY (id),
  UNIQUE KEY uq_seat_position (auditorium_id, row_label, seat_number),
  CONSTRAINT fk_seat_aud FOREIGN KEY (auditorium_id) REFERENCES auditoriums(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE showtimes (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  movie_id       INT UNSIGNED NOT NULL,
  auditorium_id  INT UNSIGNED NOT NULL,
  starts_at      DATETIME NOT NULL,
  ends_at        DATETIME NOT NULL,
  format         ENUM('2D','3D','IMAX','4DX') NOT NULL,
  audio          ENUM('original','subtitled','dubbed') NOT NULL,
  price_vnd      INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_showtime_slot (auditorium_id, starts_at),
  INDEX idx_showtimes_movie_start (movie_id, starts_at),
  CONSTRAINT fk_st_movie FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
  CONSTRAINT fk_st_aud FOREIGN KEY (auditorium_id) REFERENCES auditoriums(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE seat_holds (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  showtime_id   INT UNSIGNED NOT NULL,
  seat_id       INT UNSIGNED NOT NULL,
  user_id       INT UNSIGNED NOT NULL,
  expires_at    DATETIME NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_hold_showtime_seat (showtime_id, seat_id),
  INDEX idx_hold_user_showtime (user_id, showtime_id),
  INDEX idx_hold_expires (expires_at),
  CONSTRAINT fk_hold_showtime FOREIGN KEY (showtime_id) REFERENCES showtimes(id) ON DELETE CASCADE,
  CONSTRAINT fk_hold_seat FOREIGN KEY (seat_id) REFERENCES seats(id) ON DELETE CASCADE,
  CONSTRAINT fk_hold_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;