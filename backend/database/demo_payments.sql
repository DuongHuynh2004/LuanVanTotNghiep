CREATE TABLE IF NOT EXISTS demo_payments (
    order_id BIGINT UNSIGNED PRIMARY KEY,
    deadline DATETIME NOT NULL,
    token_hash CHAR(64) NULL UNIQUE,
    token_cipher TEXT NULL,
    qr_expires_at DATETIME NULL,
    submitted_at DATETIME NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
