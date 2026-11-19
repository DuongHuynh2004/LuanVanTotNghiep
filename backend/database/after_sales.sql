CREATE TABLE IF NOT EXISTS store_bank_account (
    id TINYINT UNSIGNED PRIMARY KEY,
    bank_name VARCHAR(120) NOT NULL,
    account_number VARCHAR(40) NOT NULL,
    account_holder VARCHAR(150) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_bank_accounts (
    order_id BIGINT UNSIGNED PRIMARY KEY,
    bank_name VARCHAR(120) NOT NULL,
    account_number VARCHAR(40) NOT NULL,
    account_holder VARCHAR(150) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_item_returns (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    request_key CHAR(36) NOT NULL UNIQUE,
    order_id BIGINT UNSIGNED NOT NULL,
    order_item_id BIGINT UNSIGNED NOT NULL,
    kind ENUM('refund','exchange') NOT NULL,
    quantity INT UNSIGNED NOT NULL,
    reason VARCHAR(1000) NOT NULL,
    replacement_sku VARCHAR(100) NULL,
    status ENUM('requested','approved','received','completed','rejected') NOT NULL DEFAULT 'requested',
    refund_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    settlement_reference VARCHAR(120) NULL,
    restocked TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (order_item_id) REFERENCES order_items(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payment_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payment_id BIGINT UNSIGNED NOT NULL,
    actor_id BIGINT UNSIGNED NOT NULL,
    status VARCHAR(32) NOT NULL,
    reference VARCHAR(120) NULL,
    bank_credit_reference VARCHAR(100) NULL UNIQUE,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (payment_id) REFERENCES payments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_return_history (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    return_id BIGINT UNSIGNED NOT NULL,
    actor_id BIGINT UNSIGNED NOT NULL,
    status VARCHAR(24) NOT NULL,
    note VARCHAR(1000) NULL,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (return_id) REFERENCES order_item_returns(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
