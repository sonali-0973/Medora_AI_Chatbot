/* Drives the acceptance workflow in a real browser against a running Medora stack.
   Usage: BASE_URL=http://127.0.0.1:5173 SHOTS=./shots node e2e/acceptance.cjs */
const { chromium } = require("playwright");
const assert = require("assert");
const fs = require("fs");

const BASE = process.env.BASE_URL || "http://127.0.0.1:5173";
const SHOTS = process.env.SHOTS || "./e2e-shots";
const PASSWORD = "Medora123!";
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const problems = [];

async function step(name, fn) {
  try { await fn(); results.push(["PASS", name]); console.log("PASS", name); }
  catch (e) { results.push(["FAIL", name]); console.log("FAIL", name, "\n   ", e.message.split("\n").slice(0, 4).join("\n    ")); process.exitCode = 1; }
}
function watch(page) {
  page.on("pageerror", (e) => problems.push(`pageerror ${page.url()}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/status of 4\d\d/.test(m.text())) problems.push(`console ${page.url()}: ${m.text()}`); });
}
const shot = (page, name, full = true) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full });
async function say(page, text) {
  await page.waitForFunction(() => !document.querySelector(".typing")); // a message sent mid-reply stays in the box
  await page.getByLabel(/Type your message|พิมพ์ข้อความ/).fill(text);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector(".typing"));
  await page.waitForTimeout(150);
}

async function signup(page, email) {
  await page.goto(`${BASE}/signup`);
  await page.getByLabel(/^(Email|อีเมล)$/).fill(email);
  await page.getByLabel(/^(Password|รหัสผ่าน)$/).fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Create account|สร้างบัญชี/ }).last().click();
  await page.waitForURL("**/portal");
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
  const stamp = Date.now();
  const email = `accept${stamp}@example.com`;
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  watch(page);
  let code, patientCode;

  await step("landing page shows the mascot, chat actions and real departments", async () => {
    await page.goto(BASE);
    await page.getByRole("heading", { name: "How can I assist you today?" }).waitFor();
    await page.locator(".medora-home .medora-mascot").waitFor();
    const actions = page.locator(".medora-actions");
    assert.equal(await actions.getByRole("button").count(), 4);
    await page.getByText("Cardiology", { exact: true }).waitFor();
    await shot(page, "01-landing");
    await actions.getByRole("button", { name: /Patient Registration/ }).click();
    await page.waitForURL("**/login");
  });
  await step("sign up with consent", async () => { await signup(page, email); await shot(page, "02-portal-new"); });
  await step("the homepage resumes a quick action after login", async () => {
    const guest = await browser.newContext();
    try {
      const p = await guest.newPage();
      await p.goto(BASE);
      await p.getByRole("button", { name: /Hospital Information/ }).click();
      await p.waitForURL("**/login");
      await p.getByLabel("Email").fill(email);
      await p.getByLabel("Password").fill(PASSWORD);
      await p.locator("form").getByRole("button", { name: "Log in" }).click();
      await p.waitForURL("**/chat");
      await p.locator(".guided-panel").getByText("Hospital information", { exact: false }).first().waitFor();
    } finally { await guest.close(); }
  });
  await step("register through chat, asking only for the missing phone", async () => {
    await page.goto(BASE);
    await page.getByText("Offline stub", { exact: false }).waitFor();
    await shot(page, "03-chat-empty", false);
    await page.locator(".medora-actions").getByRole("button", { name: /Patient Registration/ }).click();
    await page.locator(".guided-panel").waitFor();
    assert.equal(new URL(page.url()).pathname, "/");
    await say(page, `I want to register. My name is Mali Sukjai, born 1992-03-04, email ${email}, language English, reason is annual check, department Cardiology`);
    await page.getByText("What is your phone number?").waitFor();
    await say(page, "081-555-0123");
    await page.getByTestId("confirmation-card").last().waitFor();
    await shot(page, "04-chat-registration-summary", false);
    await page.getByRole("button", { name: "Confirm" }).click();
    await page.getByTestId("registration-done").waitFor();
    patientCode = (await page.getByTestId("registration-done").innerText()).match(/MDR-\d+/)[0];
  });
  await step("discover cardiologists and book by chat", async () => {
    await say(page, "I want an appointment with a heart specialist");
    await page.getByRole("button", { name: /Anchalee|Thanakorn/ }).first().waitFor();
    await shot(page, "05-chat-slots", false);
    await page.getByRole("button", { name: /Anchalee|Thanakorn/ }).first().click();
    await page.getByTestId("confirmation-card").last().waitFor();
    await page.waitForTimeout(200);
    await shot(page, "06-chat-booking-summary", false);
    await page.getByRole("button", { name: "Confirm" }).click();
    await page.getByTestId("appointment-slip").waitFor();
    code = (await page.getByTestId("appointment-slip").innerText()).match(/APT-\d{4}-\d+/)[0];
    await page.waitForTimeout(600);
    await shot(page, "07-chat-slip", false);
  });
  await step("booking shows in the patient portal", async () => {
    await page.goto(`${BASE}/portal`);
    await page.getByText(code).waitFor();
    await shot(page, "08-portal-booked");
    await page.goto(`${BASE}/appointments`);
    await page.getByText(code).waitFor();
    await shot(page, "09-my-appointments");
  });
  await step("doctor discovery, profile and web booking pages work", async () => {
    await page.goto(`${BASE}/doctors`);
    await page.getByLabel("Department").selectOption({ label: "Dermatology" });
    await page.getByText("Krit Chaiyaporn").waitFor();
    await page.getByText("Anchalee").waitFor({ state: "detached" });
    await shot(page, "10-doctors");
    await page.getByRole("link", { name: "See times" }).first().click();
    await page.waitForURL("**/book?doctor=*");
    const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
    const updatedSlots = page.waitForResponse((response) => response.url().includes(`date_from=${tomorrow}`) && response.ok());
    await page.getByLabel("From", { exact: true }).fill(tomorrow);
    const [slot] = await (await updatedSlots).json();
    assert.ok(slot, "Expected a test slot after today's cancellation window");
    const date = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${slot.date}T12:00:00`));
    await page.getByRole("button", { name: `${date} ${slot.time}, ${slot.doctor_name}` }).click();
    await page.getByTestId("booking-summary").waitFor();
    await shot(page, "11-book");
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await page.getByText("Your appointment is booked").waitFor();
    await shot(page, "12-booked");
    await page.goto(`${BASE}/profile`);
    await page.getByLabel("Phone").fill("0815550144");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByText("Changes saved.").waitFor();
    await shot(page, "13-profile");
  });
  await step("cancel and reschedule from My appointments", async () => {
    await page.goto(`${BASE}/appointments`);
    const webRow = page.getByRole("listitem").filter({ hasNotText: code });
    await webRow.getByRole("button", { name: "Reschedule" }).click();
    await page.locator("dialog button.tnum").last().click();
    await page.getByRole("button", { name: "Move to this time" }).click();
    await page.getByText("Appointment moved.").waitFor();
    await webRow.getByRole("button", { name: "Cancel appointment" }).click();
    await page.locator("dialog").getByRole("button", { name: "Cancel appointment" }).click();
    await page.getByText("Appointment cancelled.").waitFor();
  });

  const staffContext = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const staff = await staffContext.newPage();
  watch(staff);
  await step("staff log in and see the chat booking immediately", async () => {
    await staff.goto(`${BASE}/staff/login`);
    await staff.getByLabel("Email").fill("staff@medora.example.com");
    await staff.getByLabel("Password").fill(PASSWORD);
    await staff.getByRole("button", { name: "Log in" }).click();
    await staff.waitForURL(/\/staff$/);
    await staff.getByRole("heading", { name: "Appointment trends" }).waitFor();
    await shot(staff, "14-dashboard");
    await staff.goto(`${BASE}/staff/appointments`);
    await staff.getByLabel("Search by appointment ID or patient").fill(code);
    await staff.getByRole("cell", { name: code }).waitFor();
    await staff.waitForTimeout(300);
    assert.equal(await staff.locator("tbody tr").count(), 1);
    await shot(staff, "15-staff-appointments");
  });
  await step("dashboard filters, chart grouping and navigation use live staff records", async () => {
    await staff.goto(`${BASE}/staff`);
    await staff.getByRole("heading", { name: "Patient demographics" }).waitFor();
    await staff.getByRole("button", { name: "Collapse sidebar" }).click();
    await staff.getByRole("button", { name: "Expand sidebar" }).click();
    await staff.getByLabel("Department", { exact: true }).selectOption({ label: "Cardiology" });
    const weekly = staff.waitForResponse((r) => r.url().includes("/stats/dashboard?") && r.url().includes("period=week") && r.ok());
    await staff.getByLabel("Group trend by").selectOption("week");
    const stats = await (await weekly).json();
    assert.equal(stats.doctors.length, 1);
    assert.equal(stats.doctors[0].name_en, "Cardiology");
    const nextAppointments = staff.waitForResponse((r) => r.url().includes("/appointments?") && r.url().includes("scope=upcoming") && r.ok());
    await staff.getByRole("button", { name: /Upcoming/ }).click();
    const upcoming = await (await nextAppointments).json();
    assert.equal(upcoming.total, stats.appointments.upcoming);
    await staff.getByRole("link", { name: "Bed management", exact: true }).click();
    await staff.getByRole("heading", { name: "Ward capacity" }).waitFor();
    assert.equal(await staff.getByRole("button", { name: "Add ward" }).count(), 0);
    await staff.getByRole("link", { name: "Medora AI Chatbot" }).click();
    await staff.waitForURL("**/login");
    await staff.goto(`${BASE}/staff/appointments?q=${encodeURIComponent(code)}`);
  });
  await step("staff change the appointment status, and it reaches the patient", async () => {
    await staff.getByLabel(`Change status for ${code}`).selectOption("pending");
    await staff.locator("tbody span").getByText("Pending").waitFor();
    await page.goto(`${BASE}/appointments`);
    await page.getByRole("listitem").filter({ hasText: code }).getByText("Pending").waitFor();
  });
  await step("staff find the new patient and register one manually", async () => {
    await staff.goto(`${BASE}/staff/patients`);
    await staff.getByLabel(/Search by name/).fill(patientCode);
    await staff.getByRole("cell", { name: patientCode, exact: true }).waitFor();
    await shot(staff, "16-patients");
    await staff.getByRole("button", { name: `Details ${patientCode}` }).click();
    await staff.locator("dialog").getByText("Mali Sukjai").waitFor();
    await shot(staff, "17-patient-detail", false);
    await staff.keyboard.press("Escape");
    await staff.getByRole("button", { name: "Register patient" }).click();
    const dialog = staff.locator("dialog");
    await dialog.getByLabel("Full name").fill("Walk In Patient");
    await dialog.getByLabel("Date of birth").fill("1980-02-02");
    await dialog.getByLabel("Phone").fill("0815550155");
    await dialog.getByLabel("Email").fill(`walkin${stamp}@example.com`);
    await dialog.getByLabel("Preferred department").selectOption({ label: "Pediatrics" });
    await dialog.getByLabel("Reason for visiting").fill("Walk-in registration");
    await dialog.getByRole("button", { name: "Complete registration" }).click();
    await dialog.waitFor({ state: "detached" });
  });
  await step("calendar day, week and month views show real appointments", async () => {
    await staff.goto(`${BASE}/staff/calendar`);
    for (const v of ["Month", "Week", "Day"]) {
      await staff.getByRole("button", { name: v, exact: true }).click();
      await staff.waitForTimeout(250);
      await shot(staff, `18-calendar-${v.toLowerCase()}`);
    }
  });
  await step("staff see doctors and departments read-only", async () => {
    await staff.goto(`${BASE}/staff/doctors`);
    await staff.getByText("Dr. Somchai Boonmee").waitFor();
    assert.equal(await staff.getByRole("button", { name: "Add doctor" }).count(), 0);
    await staff.goto(`${BASE}/staff/departments`);
    await staff.getByRole("heading", { name: "Pediatrics" }).waitFor();
    await staff.goto(`${BASE}/staff/admin`);
    await staff.waitForURL(/\/staff$/);
  });

  const adminContext = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const admin = await adminContext.newPage();
  watch(admin);
  await step("administrator manages doctors, departments, slots, settings and logs", async () => {
    await admin.goto(`${BASE}/staff/login`);
    await admin.getByLabel("Email").fill("admin@medora.example.com");
    await admin.getByLabel("Password").fill(PASSWORD);
    await admin.getByRole("button", { name: "Log in" }).click();
    await admin.waitForURL(/\/staff$/);
    await admin.goto(`${BASE}/staff/doctors`);
    await admin.getByRole("button", { name: "Add doctor" }).click();
    const d = admin.locator("dialog");
    await d.getByLabel("Name in English").fill(`Dr. Test ${stamp}`);
    await d.getByLabel("Name in Thai").fill("นพ. ทดสอบ");
    await d.getByText("Sports Medicine").click();
    await d.getByRole("button", { name: "Save changes" }).click();
    await admin.getByRole("cell", { name: `Dr. Test ${stamp}` }).waitFor();
    await shot(admin, "19-staff-doctors");
    const row = admin.getByRole("row").filter({ hasText: `Dr. Test ${stamp}` });
    await row.getByRole("button", { name: "Schedule" }).click();
    await d.getByRole("button", { name: "Add hours" }).click();
    await d.getByText("09:00 - 12:00").waitFor();
    await d.getByRole("button", { name: "Create slots from weekly hours" }).click();
    await d.getByText("slots created").waitFor();
    await shot(admin, "20-doctor-schedule", false);
    await admin.keyboard.press("Escape");
    await row.getByRole("button", { name: "Deactivate" }).click();
    await row.getByText("Inactive").waitFor();
    await admin.goto(`${BASE}/staff/departments`);
    await admin.getByRole("heading", { name: "Cardiology" }).waitFor();
    await shot(admin, "21-departments");
    await admin.goto(`${BASE}/staff/admin`);
    await admin.getByRole("cell", { name: "staff@medora.example.com" }).waitFor();
    await shot(admin, "22-admin-staff");
    await admin.getByRole("tab", { name: "Appointment slots" }).click();
    await admin.getByLabel("Choose a doctor").selectOption({ index: 1 });
    await admin.getByRole("button", { name: /^(Block|Unblock)$/ }).first().waitFor();
    await shot(admin, "23-admin-slots");
    await admin.getByRole("tab", { name: "Settings" }).click();
    await admin.getByLabel("Booking window (days ahead)").fill("61");
    await admin.getByRole("button", { name: "Save changes" }).click();
    await admin.getByText("Changes saved.").waitFor();
    await admin.getByLabel("Booking window (days ahead)").fill("60");
    await admin.getByRole("button", { name: "Save changes" }).click();
    await shot(admin, "24-admin-settings");
    await admin.getByRole("tab", { name: "Activity log" }).click();
    await admin.getByRole("cell", { name: "appointment.status_changed" }).first().waitFor();
    await shot(admin, "25-admin-logs");
  });

  await step("the whole workflow runs in Thai", async () => {
    const th = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await th.addInitScript(() => localStorage.setItem("medora.lang", "th"));
    const p = await th.newPage();
    watch(p);
    await signup(p, `thai${stamp}@example.com`);
    await p.goto(`${BASE}/chat`);
    await say(p, `ฉันต้องการลงทะเบียน ชื่อ มาลี แสงทอง วันเกิด 14/05/2533 เบอร์ 081-555-0128 อีเมล thai${stamp}@example.com ภาษาไทย เหตุผลคือ ตรวจสุขภาพประจำปี แผนกอายุรกรรม`);
    await p.getByTestId("confirmation-card").last().waitFor();
    await say(p, "ยืนยัน");
    await p.getByTestId("registration-done").waitFor();
    await say(p, "ฉันอยากนัดหมอหัวใจ");
    await p.getByRole("button", { name: /อัญชลี|ธนากร/ }).first().click();
    await p.getByTestId("confirmation-card").nth(1).waitFor();
    await p.waitForFunction(() => !document.querySelector(".typing"));
    await say(p, "ยืนยัน");
    await p.getByTestId("appointment-slip").waitFor();
    await p.waitForTimeout(600);
    await shot(p, "26-thai-chat", false);
    await p.goto(BASE); await p.waitForTimeout(2300);
    await shot(p, "27-thai-landing");
    await p.goto(`${BASE}/portal`); await p.getByTestId("appointment-slip").waitFor();
    await shot(p, "28-thai-portal");
  });

  await step("access rules hold in the browser", async () => {
    await page.goto(`${BASE}/staff`);
    await page.waitForURL("**/portal");
    const fresh = await (await browser.newContext()).newPage();
    await fresh.goto(`${BASE}/portal`);
    await fresh.waitForURL("**/login");
    await fresh.goto(`${BASE}/staff/admin`);
    await fresh.waitForURL("**/staff/login");
  });
  await step("an invalid stored session returns the patient to login", async () => {
    const s = await browser.newContext();
    const p = await s.newPage();
    await s.addInitScript(() => { if (!sessionStorage.getItem("x")) { sessionStorage.setItem("x", "1"); localStorage.setItem("medora.token", "bad"); } });
    await p.goto(`${BASE}/portal`);
    await p.waitForURL("**/login");
  });

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, storageState: await context.storageState() });
  const m = await mobile.newPage();
  watch(m);
  await step("no sideways scrolling on a phone", async () => {
    const pages = ["/", "/portal", "/chat", "/doctors", "/book", "/appointments", "/profile"];
    for (const path of pages) {
      await m.goto(BASE + path); await m.waitForTimeout(500);
      const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 0, `${path} overflows by ${over}px`);
      await shot(m, `m${path.replace("/", "-") || "-home"}`, path !== "/chat");
    }
    const st = await (await browser.newContext({ viewport: { width: 390, height: 844 }, storageState: await staffContext.storageState() })).newPage();
    for (const path of ["/staff", "/staff/patients", "/staff/appointments", "/staff/calendar", "/staff/doctors", "/staff/departments", "/staff/beds", "/staff/analytics"]) {
      await st.goto(BASE + path); await st.waitForTimeout(500);
      const over = await st.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 0, `${path} overflows by ${over}px`);
      await shot(st, `m${path.replace(/\//g, "-")}`);
    }
    await st.getByRole("button", { name: "Open navigation" }).click();
    await st.getByRole("link", { name: "Bed management", exact: true }).click();
    await st.getByRole("heading", { name: "Ward capacity" }).waitFor();
    assert.equal(await st.getByRole("button", { name: "Open navigation" }).getAttribute("aria-expanded"), "false");
  });
  await step("no uncaught browser errors in the run", async () => { assert.deepEqual(problems, []); });
  await browser.close();
  const failed = results.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${results.length - failed} of ${results.length} steps passed`);
})();

