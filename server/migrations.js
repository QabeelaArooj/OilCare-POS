const pool = require("./db");

async function ensureSchema() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Extend existing tables safely without breaking existing data
    await client.query(`
      ALTER TABLE customers
        ADD COLUMN IF NOT EXISTS email VARCHAR(255),
        ADD COLUMN IF NOT EXISTS notes TEXT,
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
    `);

    await client.query(`
      ALTER TABLE vehicles
        ADD COLUMN IF NOT EXISTS customer_client_id TEXT,
        ADD COLUMN IF NOT EXISTS make VARCHAR(120),
        ADD COLUMN IF NOT EXISTS vehicle_type VARCHAR(120),
        ADD COLUMN IF NOT EXISTS notes TEXT,
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
    `);

    await client.query(`
      ALTER TABLE products
        ADD COLUMN IF NOT EXISTS barcode VARCHAR(120),
        ADD COLUMN IF NOT EXISTS batch_number VARCHAR(120),
        ADD COLUMN IF NOT EXISTS mfg_date DATE,
        ADD COLUMN IF NOT EXISTS expiry_date DATE,
        ADD COLUMN IF NOT EXISTS warranty VARCHAR(120),
        ADD COLUMN IF NOT EXISTS serial_number VARCHAR(120),
        ADD COLUMN IF NOT EXISTS unit VARCHAR(60),
        ADD COLUMN IF NOT EXISTS extra_fields JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
    `);

    await client.query(`
      ALTER TABLE invoices
        ADD COLUMN IF NOT EXISTS payment_method VARCHAR(60) DEFAULT 'Cash',
        ADD COLUMN IF NOT EXISTS service_type VARCHAR(120),
        ADD COLUMN IF NOT EXISTS mileage INTEGER,
        ADD COLUMN IF NOT EXISTS next_oil_change INTEGER,
        ADD COLUMN IF NOT EXISTS vehicle_reg VARCHAR(120),
        ADD COLUMN IF NOT EXISTS created_by_id TEXT,
        ADD COLUMN IF NOT EXISTS created_by_name VARCHAR(255),
        ADD COLUMN IF NOT EXISTS status VARCHAR(60) DEFAULT 'Approved',
        ADD COLUMN IF NOT EXISTS notes TEXT,
        ADD COLUMN IF NOT EXISTS extra_fields JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS is_historical BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS sale_type VARCHAR(40) DEFAULT 'Cash';
    `);

    await client.query(`
      ALTER TABLE invoice_items
        ADD COLUMN IF NOT EXISTS discount NUMERIC DEFAULT 0;
    `);

    await client.query(`
      ALTER TABLE expenses
        ADD COLUMN IF NOT EXISTS created_by_id TEXT,
        ADD COLUMN IF NOT EXISTS created_by_name VARCHAR(255);
    `);

    await client.query(`
      ALTER TABLE purchases
        ADD COLUMN IF NOT EXISTS created_by_id TEXT,
        ADD COLUMN IF NOT EXISTS created_by_name VARCHAR(255),
        ADD COLUMN IF NOT EXISTS notes TEXT,
        ADD COLUMN IF NOT EXISTS is_historical BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS product_name VARCHAR(255),
        ADD COLUMN IF NOT EXISTS quantity NUMERIC DEFAULT 1,
        ADD COLUMN IF NOT EXISTS unit_cost NUMERIC DEFAULT 0,
        ADD COLUMN IF NOT EXISTS purchase_type VARCHAR(40) DEFAULT 'Cash';
    `);

    await client.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS client_id TEXT,
        ADD COLUMN IF NOT EXISTS username VARCHAR(120),
        ADD COLUMN IF NOT EXISTS pin VARCHAR(10),
        ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS status VARCHAR(40) DEFAULT 'Active',
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
    `);
    await client.query(`
      ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
    `).catch(() => {});
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_client_id_unique
      ON users (client_id) WHERE client_id IS NOT NULL;
    `);
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique
      ON users (LOWER(username)) WHERE username IS NOT NULL AND username <> '';
    `);

    // 2. New Business Settings & Customization Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS business_settings (
        id SERIAL PRIMARY KEY,
        client_id TEXT UNIQUE NOT NULL,
        business_type VARCHAR(120) DEFAULT 'Oil Change Business',
        business_name VARCHAR(255) DEFAULT 'BizManager Store',
        email VARCHAR(255),
        phone VARCHAR(80),
        address TEXT,
        currency VARCHAR(40) DEFAULT 'PKR (Rs.)',
        logo_data TEXT,
        enabled_modules JSONB DEFAULT '{}'::jsonb,
        optional_fields JSONB DEFAULT '{}'::jsonb,
        print_settings JSONB DEFAULT '{}'::jsonb,
        sms_settings JSONB DEFAULT '{}'::jsonb,
        setup_completed BOOLEAN DEFAULT FALSE,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. New Other Income Table (strictly separated from Sales / Loans / Investments)
    await client.query(`
      CREATE TABLE IF NOT EXISTS other_income (
        id SERIAL PRIMARY KEY,
        client_id TEXT UNIQUE NOT NULL,
        income_type VARCHAR(80) NOT NULL,
        amount NUMERIC NOT NULL,
        income_date DATE NOT NULL DEFAULT CURRENT_DATE,
        description TEXT,
        payment_method VARCHAR(60) DEFAULT 'Cash',
        reference_number VARCHAR(120),
        created_by_id TEXT,
        created_by_name VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 4. New Loans & Loan Installments Tables
    await client.query(`
      CREATE TABLE IF NOT EXISTS loans (
        id SERIAL PRIMARY KEY,
        client_id TEXT UNIQUE NOT NULL,
        lender_name VARCHAR(255) NOT NULL,
        loan_amount NUMERIC NOT NULL,
        received_date DATE NOT NULL DEFAULT CURRENT_DATE,
        loan_type VARCHAR(80) DEFAULT 'Business Loan',
        payment_method VARCHAR(60) DEFAULT 'Cash',
        description TEXT,
        total_installments INTEGER DEFAULT 1,
        remaining_amount NUMERIC NOT NULL DEFAULT 0,
        status VARCHAR(40) DEFAULT 'Active',
        created_by_id TEXT,
        created_by_name VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS loan_installments (
        id SERIAL PRIMARY KEY,
        client_id TEXT UNIQUE NOT NULL,
        loan_client_id TEXT NOT NULL,
        loan_id INTEGER REFERENCES loans(id) ON DELETE CASCADE,
        installment_number INTEGER NOT NULL DEFAULT 1,
        amount NUMERIC NOT NULL,
        paid_amount NUMERIC NOT NULL DEFAULT 0,
        due_date DATE,
        paid_date DATE,
        status VARCHAR(40) DEFAULT 'Pending',
        payment_method VARCHAR(60) DEFAULT 'Cash',
        interest_amount NUMERIC DEFAULT 0,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 5. Multi-user Activity Notifications Table
    await client.query(`
      CREATE TABLE IF NOT EXISTS activity_notifications (
        id SERIAL PRIMARY KEY,
        client_id TEXT UNIQUE NOT NULL,
        user_id TEXT,
        user_name VARCHAR(255),
        activity_type VARCHAR(80) NOT NULL,
        record_type VARCHAR(80),
        record_id TEXT,
        record_number VARCHAR(120),
        amount NUMERIC DEFAULT 0,
        description TEXT,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query("COMMIT");
    console.log("BizManager PostgreSQL schema verified.");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Schema migration error:", error.message);
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { ensureSchema };
