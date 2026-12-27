PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  price_minor INTEGER NOT NULL DEFAULT 0,
  max_employees INTEGER NOT NULL DEFAULT 50,
  features_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  domain TEXT,
  logo_url TEXT,
  plan_id INTEGER REFERENCES plans(id),
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER REFERENCES companies(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'employee',
  status TEXT NOT NULL DEFAULT 'active',
  employee_id INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  address TEXT,
  lat REAL,
  lng REAL,
  geofence_radius_m INTEGER DEFAULT 200,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS designations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  start_time TEXT NOT NULL DEFAULT '09:00',
  end_time TEXT NOT NULL DEFAULT '18:00',
  grace_minutes INTEGER NOT NULL DEFAULT 10,
  weekly_off_days TEXT NOT NULL DEFAULT '5',
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  user_id INTEGER,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  address TEXT,
  emergency_contact TEXT,
  department_id INTEGER,
  designation_id INTEGER,
  branch_id INTEGER,
  shift_id INTEGER,
  joining_date TEXT,
  date_of_birth TEXT,
  employment_type TEXT DEFAULT 'full_time',
  status TEXT NOT NULL DEFAULT 'Active',
  basic_salary_minor INTEGER NOT NULL DEFAULT 0,
  house_rent_minor INTEGER NOT NULL DEFAULT 0,
  medical_minor INTEGER NOT NULL DEFAULT 0,
  transport_minor INTEGER NOT NULL DEFAULT 0,
  other_allowance_minor INTEGER NOT NULL DEFAULT 0,
  bank_account TEXT,
  bkash_number TEXT,
  photo_url TEXT,
  nid_number TEXT,
  nid_front_url TEXT,
  nid_back_url TEXT,
  blood_group TEXT,
  emergency_name TEXT,
  emergency_relation TEXT,
  permanent INTEGER NOT NULL DEFAULT 1,
  expense_auto_approve INTEGER NOT NULL DEFAULT 0,
  exit_note TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(company_id, code)
);

CREATE TABLE IF NOT EXISTS employee_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  from_designation TEXT,
  to_designation TEXT,
  from_department TEXT,
  to_department TEXT,
  from_branch TEXT,
  to_branch TEXT,
  note TEXT,
  effective_date TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS employee_custom_fields (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  field_key TEXT NOT NULL,
  label TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'text',
  required INTEGER NOT NULL DEFAULT 0,
  options_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS employee_custom_values (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  field_id INTEGER NOT NULL,
  value TEXT,
  UNIQUE(employee_id, field_id)
);

CREATE TABLE IF NOT EXISTS employee_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  file_name TEXT,
  file_url TEXT,
  uploaded_by INTEGER,
  uploaded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  check_in TEXT,
  check_out TEXT,
  status TEXT NOT NULL DEFAULT 'Present',
  method TEXT NOT NULL DEFAULT 'manual',
  lat REAL,
  lng REAL,
  selfie_url TEXT,
  note TEXT,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  early_minutes INTEGER NOT NULL DEFAULT 0,
  wfh INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(employee_id, date)
);

CREATE TABLE IF NOT EXISTS attendance_corrections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  requested_check_in TEXT,
  requested_check_out TEXT,
  requested_status TEXT,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  decided_by INTEGER,
  decided_at TEXT,
  decision_note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leave_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  annual_quota INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 1,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS leave_balances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  leave_type_id INTEGER NOT NULL,
  year INTEGER NOT NULL,
  allocated REAL NOT NULL DEFAULT 0,
  used REAL NOT NULL DEFAULT 0,
  UNIQUE(employee_id, leave_type_id, year)
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  leave_type_id INTEGER NOT NULL,
  from_date TEXT NOT NULL,
  to_date TEXT NOT NULL,
  days REAL NOT NULL,
  pay_type TEXT NOT NULL DEFAULT 'paid',
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  decided_by INTEGER,
  decided_at TEXT,
  decision_note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS holidays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  month TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft',
  note TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  processed_at TEXT,
  UNIQUE(company_id, month)
);

CREATE TABLE IF NOT EXISTS payroll_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  run_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  basic INTEGER NOT NULL DEFAULT 0,
  house_rent INTEGER NOT NULL DEFAULT 0,
  medical INTEGER NOT NULL DEFAULT 0,
  transport INTEGER NOT NULL DEFAULT 0,
  other_allowance INTEGER NOT NULL DEFAULT 0,
  overtime INTEGER NOT NULL DEFAULT 0,
  festival_bonus INTEGER NOT NULL DEFAULT 0,
  monthly_bonus INTEGER NOT NULL DEFAULT 0,
  gross INTEGER NOT NULL DEFAULT 0,
  absent_deduction INTEGER NOT NULL DEFAULT 0,
  advance_deduction INTEGER NOT NULL DEFAULT 0,
  loan_deduction INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0,
  pf_employee INTEGER NOT NULL DEFAULT 0,
  other_deduction INTEGER NOT NULL DEFAULT 0,
  net INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  UNIQUE(run_id, employee_id)
);

CREATE TABLE IF NOT EXISTS advance_salaries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  amount_minor INTEGER NOT NULL,
  reason TEXT,
  month TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  decided_by INTEGER,
  decided_at TEXT,
  recovery_done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS employee_loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  principal_minor INTEGER NOT NULL,
  installment_minor INTEGER NOT NULL,
  remaining_minor INTEGER NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  decided_by INTEGER,
  decided_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  content TEXT NOT NULL,
  hours REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(employee_id, date)
);

CREATE TABLE IF NOT EXISTS daily_report_ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  report_id INTEGER NOT NULL,
  rater_id INTEGER NOT NULL,
  stars INTEGER NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(report_id, rater_id)
);

CREATE TABLE IF NOT EXISTS bonuses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  month TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'regular',
  calc_type TEXT NOT NULL DEFAULT 'fixed',
  percent REAL,
  amount_minor INTEGER NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  created_by INTEGER,
  approved_by INTEGER,
  approved_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  branch_id INTEGER,
  important INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS notice_reads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  notice_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  read_at TEXT NOT NULL,
  UNIQUE(notice_id, user_id)
);

CREATE TABLE IF NOT EXISTS expense_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  expense_date TEXT,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  decided_by INTEGER,
  decided_at TEXT,
  decision_note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  department_id INTEGER,
  location TEXT,
  type TEXT DEFAULT 'full_time',
  description TEXT,
  status TEXT NOT NULL DEFAULT 'Open',
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS applicants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  job_id INTEGER,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  cv_url TEXT,
  status TEXT NOT NULL DEFAULT 'Applied',
  interview_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS onboarding_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  owner TEXT,
  due_date TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  done_by INTEGER,
  done_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS performance_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  period TEXT NOT NULL,
  targets TEXT,
  kpis_json TEXT NOT NULL DEFAULT '[]',
  score REAL,
  feedback TEXT,
  reviewer_id INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  tag TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT,
  status TEXT NOT NULL DEFAULT 'Available',
  assigned_employee_id INTEGER,
  assigned_at TEXT,
  returned_at TEXT,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS recognitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  from_employee_id INTEGER NOT NULL,
  to_employee_id INTEGER NOT NULL,
  points INTEGER NOT NULL DEFAULT 10,
  reason TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enps_surveys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  month TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',
  created_at TEXT NOT NULL,
  UNIQUE(company_id, month)
);

CREATE TABLE IF NOT EXISTS enps_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  survey_id INTEGER NOT NULL,
  department_id INTEGER,
  score INTEGER NOT NULL,
  comment TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other',
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Normal',
  status TEXT NOT NULL DEFAULT 'Open',
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS ticket_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  ticket_id INTEGER NOT NULL,
  author_id INTEGER,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saved_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  config_json TEXT NOT NULL,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  company_id INTEGER NOT NULL,
  key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  PRIMARY KEY (company_id, key)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER,
  user_id INTEGER,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER,
  user_id INTEGER,
  email TEXT,
  at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER,
  channel TEXT NOT NULL DEFAULT 'email',
  to_addr TEXT NOT NULL,
  subject TEXT,
  body TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at TEXT NOT NULL,
  sent_at TEXT
);

CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trainings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL,
  employee_id INTEGER,
  title TEXT NOT NULL,
  provider TEXT,
  start_date TEXT,
  end_date TEXT,
  hours REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Planned',
  certificate_no TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);
