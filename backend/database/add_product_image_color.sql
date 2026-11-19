SET @image_color_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_images' AND COLUMN_NAME = 'color'
);
SET @image_color_sql = IF(@image_color_exists = 0,
    'ALTER TABLE product_images ADD COLUMN color VARCHAR(50) NULL AFTER image_path',
    'SELECT 1');
PREPARE image_color_statement FROM @image_color_sql;
EXECUTE image_color_statement;
DEALLOCATE PREPARE image_color_statement;
