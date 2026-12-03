
const nodemailer = require("nodemailer");
const cron = require("node-cron");
const { gzipSync } = require("node:zlib");
const util = require("node:util");
const pool = require("./db");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function getErrorDetails(error) {
  if (!error) return "Unknown error (empty error object)";

  const details = [];

  if (error.message) details.push(`Message: ${error.message}`);
  if (error.code) details.push(`Code: ${error.code}`);
  if (error.responseCode) details.push(`SMTP Code: ${error.responseCode}`);
  if (error.command) details.push(`Command: ${error.command}`);
  if (error.response) details.push(`Response: ${error.response}`);
  if (error.stack) details.push(`Stack: ${error.stack}`);

  if (details.length === 0) {
    return util.inspect(error, {
      depth: 4,
      colors: false
    });
  }

  return details.join("\n");
}

function createTransporter() {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    throw new Error(
      "GMAIL_USER or GMAIL_APP_PASSWORD is missing in server/.env"
    );
  }

  return nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  requireTLS: true,
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, "")
  },
  connectionTimeout: 30000,
  greetingTimeout: 30000,
  socketTimeout: 60000
});
}

async function createDatabaseBackup() {
  let client;
  let transactionStarted = false;
  let stage = "Connecting to Neon database";

  try {
    client = await pool.connect();

    stage = "Starting read-only database transaction";

    await client.query(
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY"
    );

    transactionStarted = true;

    stage = "Reading database table list";

    const tablesResult = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);

    const backup = {
      application: "BizManager POS",
      backup_date: new Date().toISOString(),
      database: "Neon PostgreSQL",
      tables: {}
    };

    for (const row of tablesResult.rows) {
      stage = `Reading table: ${row.table_name}`;

      const safeName = row.table_name.replace(/"/g, '""');

      const result = await client.query(
        `SELECT * FROM public."${safeName}"`
      );

      backup.tables[row.table_name] = result.rows;

      console.log(
        `Backup table completed: ${row.table_name} (${result.rowCount} rows)`
      );
    }

    stage = "Committing database transaction";

    await client.query("COMMIT");
    transactionStarted = false;

    return backup;

  } catch (error) {
    if (transactionStarted && client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Backup rollback error:",
          getErrorDetails(rollbackError)
        );
      }
    }

    throw new Error(
      `${stage} failed:\n${getErrorDetails(error)}`
    );

  } finally {
    if (client) client.release();
  }
}

async function sendBackupEmailOnce() {
  let stage = "Creating database backup";
  let transporter;

  try {
    const backup = await createDatabaseBackup();

    stage = "Compressing database backup";

    const compressed = gzipSync(
      Buffer.from(JSON.stringify(backup, null, 2), "utf8")
    );

    const date = new Date().toISOString().replace(/[:.]/g, "-");

    stage = "Creating Gmail transporter";

    transporter = createTransporter();

    stage = "Verifying Gmail connection";

    await transporter.verify();

    stage = "Sending backup email";

    const result = await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to: process.env.BACKUP_EMAIL_TO || "fstautocare@gmail.com",
      subject: `BizManager Database Backup - ${date}`,
      text:
        "Attached is the BizManager database backup.\n" +
        `Backup date: ${backup.backup_date}\n` +
        `Tables included: ${Object.keys(backup.tables).length}\n` +
        "The attachment is a compressed JSON file (.json.gz).",
      attachments: [{
        filename: `BizManager-Backup-${date}.json.gz`,
        content: compressed,
        contentType: "application/gzip"
      }]
    });

    console.log("Gmail accepted backup email:", result.messageId);

    return {
      success: true,
      tables: Object.keys(backup.tables).length,
      recipient: process.env.BACKUP_EMAIL_TO || "fstautocare@gmail.com",
      compressedBytes: compressed.length,
      messageId: result.messageId
    };

  } catch (error) {
    throw new Error(
      `${stage} failed:\n${getErrorDetails(error)}`
    );

  } finally {
    if (transporter) transporter.close();
  }
}

let backupInProgress = false;

async function sendBackupEmail() {
  if (backupInProgress) {
    throw new Error("A backup is already in progress.");
  }

  backupInProgress = true;

  const maxAttempts = Math.max(
    1,
    Number(process.env.BACKUP_MAX_ATTEMPTS || 3)
  );

  try {
    let lastError;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        console.log(
          `OilCare backup attempt ${attempt}/${maxAttempts}...`
        );

        const result = await sendBackupEmailOnce();

        console.log("OilCare backup email sent successfully.");

        return result;

      } catch (error) {
        lastError = error;

        console.error(
          `Backup attempt ${attempt} failed:\n`,
          getErrorDetails(error)
        );

        if (attempt < maxAttempts) {
          await sleep(
            Math.min(5000 * (2 ** (attempt - 1)), 30000)
          );
        }
      }
    }

    throw lastError || new Error("Backup failed.");

  } finally {
    backupInProgress = false;
  }
}

function startDailyBackup() {
  const schedule = process.env.BACKUP_CRON || "0 9 * * *";

  if (
    !process.env.GMAIL_USER ||
    !process.env.GMAIL_APP_PASSWORD
  ) {
    console.warn(
      "Daily email backup NOT scheduled: Gmail credentials are missing."
    );
    return;
  }

  if (!cron.validate(schedule)) {
    console.error(`Invalid BACKUP_CRON expression: ${schedule}`);
    return;
  }

  cron.schedule(
    schedule,
    async () => {
      try {
        await sendBackupEmail();
      } catch (error) {
        console.error(
          "Daily backup failed after retries:",
          getErrorDetails(error)
        );
      }
    },
    {
      timezone: "Asia/Karachi"
    }
  );

  console.log(
    `Daily OilCare email backup scheduled: ${schedule} (Asia/Karachi).`
  );
}

module.exports = {
  sendBackupEmail,
  startDailyBackup
};
