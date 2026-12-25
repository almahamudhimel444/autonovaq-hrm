'use client';

import { createContext, useContext, useEffect, useState } from 'react';

const en = {
  appName: 'Shunno HRM',
  brandSub: 'HR Platform',
  // nav
  navMain: 'Main', navManage: 'Management', navSystem: 'System', navSelf: 'Self Service',
  dashboard: 'Dashboard', employees: 'Employees', attendance: 'Attendance', leave: 'Leave',
  payroll: 'Payroll', approvals: 'Approvals', dailyReports: 'Daily Reports', bonuses: 'Bonus',
  notices: 'Notices', birthdays: 'Birthdays & Anniversaries', onboarding: 'Onboarding',
  recruitment: 'Recruitment', performance: 'Performance', assets: 'Assets', recognition: 'Recognition',
  enps: 'eNPS Survey', helpdesk: 'HR Help Desk', expenses: 'Expenses', reports: 'Reports & Analytics',
  settings: 'Settings', superadmin: 'Platform Admin', myPayslips: 'My Payslips',
  myAttendance: 'My Attendance', myLeave: 'My Leave', myDailyReports: 'My Daily Reports',
  myExpenses: 'My Expenses', myTickets: 'My Tickets',
  // common
  login: 'Sign in', logout: 'Log out', register: 'Create company account', email: 'Email',
  password: 'Password', name: 'Name', companyName: 'Company name', phone: 'Phone',
  submit: 'Submit', cancel: 'Cancel', save: 'Save', add: 'Add', edit: 'Edit', delete: 'Delete',
  close: 'Close', search: 'Search', filter: 'Filter', all: 'All', actions: 'Actions',
  status: 'Status', date: 'Date', amount: 'Amount', reason: 'Reason', note: 'Note', view: 'View',
  download: 'Download', export: 'Export', month: 'Month', today: 'Today', days: 'Days',
  total: 'Total', employee: 'Employee', present: 'Present', absent: 'Absent', late: 'Late',
  active: 'Active', resigned: 'Resigned', pending: 'Pending', approved: 'Approved',
  rejected: 'Rejected', draft: 'Draft', processed: 'Processed', paid: 'Paid', open: 'Open',
  inProgress: 'In Progress', resolved: 'Resolved', noData: 'No data yet', language: 'Language',
  welcome: 'Welcome', emailPlaceholder: 'you@company.com', demoAccounts: 'Demo accounts',
  // landing
  landTag: 'One platform for people, attendance, payroll and growth',
  landTitle: 'Simple, complete HR for every Bangladeshi company',
  landLead: 'Employee records, GPS attendance, leave, payroll with bank & bKash salary lists, daily report rating, monthly bonus and recognition — all in one place, in Bangla and English.',
  landStart: 'Create your company', landLogin: 'Sign in to your company',
  landF1: 'Employee records', landF1d: 'Profiles, documents, custom fields, onboarding checklist and exit settlement.',
  landF2: 'Attendance & leave', landF2d: 'GPS/selfie/QR check-in, geofence flags, leave balance and approval inbox.',
  landF3: 'Payroll', landF3d: 'Attendance-driven payroll, tax/PF from settings, payslips and bKash/bank export lists.',
  landF4: 'Daily report & bonus', landF4d: 'Rate daily reports, monthly best-worker leaderboard and budget-guarded bonus.',
  landF5: 'Recruitment & growth', landF5d: 'Jobs, applicants, performance reviews, assets and recognition in one flow.',
  landF6: 'Secure multi-tenant', landF6d: 'Separate company data, role permissions, audit logs and Bangla/English.',
  // auth
  authLoginTitle: 'Sign in', authLoginSub: 'Use your company account to continue.',
  authRegisterTitle: 'Create your company', authRegisterSub: 'Start with a tenant for your company and an admin account.',
  haveAccount: 'Already have an account?', noAccount: 'New company?',
  signIn: 'Sign in', createAccount: 'Create company',
  // dashboard
  kpiEmployees: 'Total employees', kpiPresentToday: 'Present today', kpiPending: 'Pending approvals',
  kpiOpenTickets: 'Open tickets', kpiPayroll: 'Last payroll',
  headcount: 'Headcount by department', attendanceTrend: 'Attendance — last 7 days',
  recentNotices: 'Recent notices', quickActions: 'Quick actions', celebrationsThisMonth: 'Celebrations this month',
  // employees
  addEmployee: 'Add employee', code: 'Code', department: 'Department', designation: 'Designation',
  branch: 'Branch', shift: 'Shift', joiningDate: 'Joining date', dob: 'Date of birth',
  employmentType: 'Employment type', basic: 'Basic salary', houseRent: 'House rent',
  medical: 'Medical', transport: 'Transport', otherAllowance: 'Other allowance',
  bankAccount: 'Bank account', bkashNumber: 'bKash number', statusLabel: 'Status',
  profile: 'Profile', documents: 'Documents', onboardingTasks: 'Onboarding checklist',
  finalSettlement: 'Final settlement draft', resign: 'Mark resigned', createLogin: 'Create employee login',
  loginPassword: 'Login password', customFields: 'Custom fields', addCustomField: 'Add custom field',
  fieldLabel: 'Field label', fieldType: 'Field type', requiredField: 'Required',
  addDocument: 'Add document', docTitle: 'Document title', fileName: 'File name', addTask: 'Add task',
  owner: 'Owner', dueDate: 'Due date', markDone: 'Mark done', done: 'Done',
  fullTime: 'Full time', partTime: 'Part time', contract: 'Contract', intern: 'Intern',
  // attendance
  checkIn: 'Check in', checkOut: 'Check out', manualEntry: 'Manual attendance', correctionRequest: 'Correction request',
  todayAttendance: 'Today', myAttendance: 'My attendance', attendanceList: 'Attendance list',
  useMyLocation: 'Use my location', inOfficeConfirm: 'I am in the office', workFromHome: 'Work from home',
  time: 'Time', method: 'Method', lateMin: 'Late (min)', noteOpt: 'Note (optional)',
  requestCorrection: 'Request correction', newStatus: 'New status', reasonLabel: 'Reason',
  selfieOptional: 'Selfie/QR code reference (optional)',
  // leave
  leaveType: 'Leave type', fromDate: 'From date', toDate: 'To date', applyLeave: 'Apply for leave',
  balance: 'Balance', allocated: 'Allocated', used: 'Used', remaining: 'Remaining',
  myRequests: 'My requests', allRequests: 'All requests', holidays: 'Holidays', addHoliday: 'Add holiday',
  // payroll
  createRun: 'Create payroll run', process: 'Process payroll', markPaid: 'Mark as paid',
  payslip: 'Payslip', gross: 'Gross', deductions: 'Deductions', netPay: 'Net payable',
  overtime: 'Overtime', festivalBonus: 'Festival bonus', monthlyBonus: 'Monthly bonus',
  absentDeduction: 'Attendance deduction', advanceDeduction: 'Advance salary recovery',
  loanDeduction: 'Loan installment', tax: 'Income tax', pf: 'Provident fund (employee)',
  otherDeduction: 'Other deduction', bonusesTitle: 'Monthly bonus', awardBonus: 'Award bonus',
  budgetAllocated: 'Budget allocated', budgetSpent: 'Spent', budgetRemaining: 'Remaining',
  budgetMonth: 'This month bonus budget', bonusReason: 'Reason / note', exportBank: 'Export bank list',
  exportBkash: 'Export bKash list', editItem: 'Correct item', runMonth: 'Payroll month',
  advanceSalary: 'Advance salary', loan: 'Loan', requestAdvance: 'Request advance', requestLoan: 'Request loan',
  principal: 'Principal', installment: 'Monthly installment', recoveryDone: 'Recovered',
  // approvals
  approvalsInbox: 'Approval inbox', approve: 'Approve', reject: 'Reject', decided: 'Decided',
  type: 'Type', requester: 'Requester', details: 'Details',
  // daily reports
  submitReport: 'Submit daily report', reportContent: 'What did you do today?', hoursWorked: 'Hours worked',
  rateReport: 'Rate', stars: 'Stars', leaderboard: 'Monthly best-worker leaderboard',
  avgStars: 'Avg stars', ratings: 'Ratings', myRating: 'My rating', rated: 'Rated', awaitingRating: 'Awaiting rating',
  // notices
  addNotice: 'Add notice', title: 'Title', body: 'Message', important: 'Important',
  markRead: 'Mark as read', readBy: 'Read', markNotRead: 'Unread', branchOptional: 'Branch (optional)',
  // birthdays
  birthdaysTab: 'Birthdays', anniversaries: 'Work anniversaries', years: 'years',
  // onboarding
  pendingTasks: 'Pending tasks', allTasksDone: 'All tasks done', employeesOnboarding: 'Employees in onboarding',
  // recruitment
  jobs: 'Job postings', applicants: 'Applicants', addJob: 'Add job', addApplicant: 'Add candidate',
  jobTitle: 'Job title', location: 'Location', description: 'Description', candidateName: 'Candidate name',
  cvUrl: 'CV link', interviewAt: 'Interview time', hire: 'Hire', hired: 'Hired', applied: 'Applied',
  interview: 'Interview', offered: 'Offered', rejectedC: 'Rejected', openJob: 'Open', closedJob: 'Closed',
  // performance
  addReview: 'Add review', period: 'Period', targets: 'Targets', kpis: 'KPIs (comma separated)',
  score: 'Score (0-100)', feedback: 'Manager feedback', reviewer: 'Reviewer',
  // assets
  addAsset: 'Add asset', assign: 'Assign', returnAsset: 'Return', tag: 'Asset tag', assetType: 'Type',
  assignedTo: 'Assigned to', available: 'Available', assigned: 'Assigned',
  // recognition
  giveRecognition: 'Recognise a colleague', points: 'Points', recognise: 'Recognise',
  to: 'To', from: 'From', leaderboardR: 'Recognition leaderboard',
  // enps
  enpsTitle: 'Monthly anonymous eNPS survey', enpsQuestion: 'How likely are you to recommend this company as a place to work? (0-10)',
  enpsSubmit: 'Submit anonymously', enpsResult: 'eNPS result', enpsAvg: 'Average score', enpsScore: 'eNPS score',
  responses: 'Responses', byDepartment: 'By department', anonymousNote: 'Answers are anonymous. Only averages are shown to admin.',
  // helpdesk
  newTicket: 'Open ticket', category: 'Category', subject: 'Subject', message: 'Message', priority: 'Priority',
  reply: 'Reply', sendReply: 'Send reply', ticketStatus: 'Ticket status', salary: 'Salary', documentsCat: 'Documents', other: 'Other',
  // expenses
  newExpense: 'New expense', expenseDate: 'Expense date', categoryExp: 'Category',
  // reports
  reportType: 'Data set', columns: 'Columns', sortBy: 'Sort by', runReport: 'Run report',
  saveReport: 'Save report', savedReports: 'Saved reports', rows: 'Rows', customReport: 'Custom report builder',
  // settings
  companyProfile: 'Company profile', orgSetup: 'Organisation setup', payrollSettings: 'Payroll settings',
  taxSlabs: 'Income tax slabs', addSlab: 'Add slab', upTo: 'Up to (BDT/year)', rate: 'Rate %',
  pfEmployeeRate: 'PF employee rate %', pfCompanyRate: 'PF company rate %', gratuityMonths: 'Gratuity (basic months per year)',
  overtimeRate: 'Overtime rate (BDT/hour)', lateDeduction: 'Late deduction (BDT per late day)',
  absentMode: 'Absent deduction', absentDaily: 'Daily (salary / 30)', absentOff: 'Off',
  bonusBudgetAllocated: 'Monthly bonus budget (BDT)', saveSettings: 'Save settings',
  branches: 'Branches', departments: 'Departments', designations: 'Designations', shifts: 'Shifts',
  leaveTypes: 'Leave types', annualQuota: 'Annual quota', paidLeave: 'Paid leave',
  startTime: 'Start time', endTime: 'End time', graceMinutes: 'Grace (min)', weeklyOff: 'Weekly off (day numbers, 5=Fri)',
  auditLogs: 'Audit logs', loginHistory: 'Login history', orgName: 'Name', address: 'Address',
  addBranch: 'Add branch', addDept: 'Add department', addDesig: 'Add designation', addShift: 'Add shift', addLeaveType: 'Add leave type',
  // superadmin
  companies: 'Companies', plans: 'Plans', users: 'Users', suspend: 'Suspend', activate: 'Activate',
  plan: 'Plan', maxEmployees: 'Max employees', price: 'Price (BDT)',
  // misc
  noPermission: 'You do not have permission for this action.',
  somethingWrong: 'Something went wrong.',
  confirmDelete: 'Are you sure?',
  saved: 'Saved', emergencyContact: 'Emergency contact', self: 'Me',
  // branding / theme
  darkMode: 'Dark mode', lightMode: 'Light mode', theme: 'Theme',
  // dashboard finance
  financeTitle: 'Company money — this month', salaryThisMonth: 'Salary (net) this month', bonusThisMonth: 'Bonus approved',
  expensesThisMonth: 'Office expenses', todayExpense: "Today's expense", dailyExpenseChart: 'Daily office expense — this month',
  expenseChartNote: 'Approved expense claims per day', headcountByBranch: 'Headcount by branch & department', unassigned: 'Unassigned',
  // employee profile
  editProfile: 'Edit profile', deactivate: 'Deactivate', activateEmp: 'Activate', photo: 'Photo', uploadPhoto: 'Upload photo',
  nid: 'National ID (NID)', nidNumber: 'NID number', nidFront: 'NID front side', nidBack: 'NID back side',
  upload: 'Upload', replace: 'Replace', personalInfo: 'Personal information', jobInfo: 'Job information',
  salaryInfo: 'Salary & allowances', bankInfo: 'Bank & mobile banking', changeHistory: 'Change history',
  promotion: 'Promotion', transfer: 'Transfer', resignation: 'Resignation', statusChange: 'Status change',
  employeeHistory: 'Promotions & resignations', allChanges: 'All changes', addNew: 'Add new',
  newDepartment: 'New department name', newDesignation: 'New designation (post) name', newBranch: 'New branch name',
  profileHint: 'Changing designation, department or branch is saved in the change history.',
  allDepartments: 'All departments', allBranches: 'All branches', editHint: 'Add a note for this change (optional)',
  savedProfile: 'Profile saved', noPhoto: 'Not uploaded yet',
  // attendance
  onTime: 'On time', monthView: 'Month', dayView: 'Day', allEmployees: 'All employees', allStatuses: 'All statuses',
  requestedCheckIn: 'Requested check-in time', requestedCheckOut: 'Requested check-out time', optional: 'optional',
  clickRowHint: 'Click a row to edit it in the manual form.',
  // leave
  giveLeave: 'Give leave (manual)', manualLeaveNote: 'Admin can record leave directly. It is saved as Approved and updates attendance and draft payroll.',
  leaveGranted: 'Leave recorded',
  // employee extras
  bloodGroup: 'Blood group', emergencyName: 'Emergency contact name', emergencyRelation: 'Relation',
  permanentEmp: 'Permanent employee', autoApproveExpenses: 'Auto-approve this employee\'s expenses (owner permission)',
  manageOrg: 'Departments · Designations · Branches', orgManageHint: 'Add departments, designations (posts) and branches here before adding employees.',
  moveToTrash: 'Move to trash', deleteEmployee: 'Delete employee', confirmTrashEmployee: 'Move this employee to the trash bin? Records stay safe and can be restored.',
  // trash bin
  trashBin: 'Trash bin', trashNote: 'Deleted items stay here until you restore them or delete them for good. Payroll and money records are never deleted.',
  restore: 'Restore', deleteForever: 'Delete forever', confirmDeleteForever: 'Delete this item for good? This cannot be undone.',
  deletedAt: 'Deleted', trashEmpty: 'Trash is empty', inactiveOnly: 'Inactive',
  // leave pay type
  paid: 'Paid', unpaid: 'Unpaid', payType: 'Paid or unpaid', paidLeaveOpt: 'Paid leave', unpaidLeaveOpt: 'Unpaid leave (no salary)',
  permanentOnlyUnpaid: 'Only permanent employees can apply for unpaid leave. Management can give unpaid leave manually.',
  reasonRequired: 'Reason is required', statusNote: 'Status',
  // bonus
  bulkBonus: 'Bulk bonus', eidBonus: 'Eid bonus', regularBonus: 'Monthly bonus', bonusKind: 'Bonus type',
  fixedBonus: 'Fixed amount', percentBonus: 'Percent of basic salary', percent: 'Percent (%)', amountOrPercent: 'Amount (৳) / Percent (%)',
  selectEmployees: 'Select employees', selectAll: 'Select all', bonusCalc: 'Bonus calculated on basic salary',
  bonusAllHint: 'Choose "All employees" to give the same bonus to everyone, or pick 1 or more people in Bulk bonus.',
  // expenses
  autoApproveNote: 'Owner / partner expenses are approved automatically. Employees with owner permission also need no approval.',
  autoApproved: 'Auto-approved',
  // CEO panel
  navExec: 'Executive', ceoPanel: 'CEO Panel', ceoTitle: 'CEO Panel',
  ceoSubtitle: 'Company-wide overview for the CEO and management.',
  ceoOnProbation: 'On probation', ceoUnmarked: 'Not marked', ceoPendingByType: 'Pending approvals by type',
  ceoPayrollThisMonth: 'Payroll this month', ceoBonusApproved: 'Bonus approved', ceoExpenseThisMonth: 'Expenses this month',
  ceoAdvanceApproved: 'Advances approved', ceoLoanOutstanding: 'Loan outstanding', ceoBudget: 'Bonus budget',
  ceoByDesignation: 'Headcount by designation', ceoByBranch: 'Headcount by branch',
  ceoEngagement: 'Engagement', ceoEnpsScore: 'eNPS score', ceoEmployees: 'employees',
  ceoTopPerformers: 'Top performers', ceoRecentJoiners: 'Recent joiners', ceoCelebrations: 'Birthdays & anniversaries',
  ceoPoints: 'points', ceoAwards: 'awards', ceoNoAccess: 'CEO panel is only for the CEO and management.',
  ceoApprovals: 'Approvals', ceoLeaveThisMonth: 'Leave this month', ceoUnpaidLeaves: 'unpaid',
  ceoAttendanceToday: 'Attendance today', ceoGross: 'Gross', ceoNet: 'Net',
};

const bn = {
  appName: 'শূন্য এইচআরএম',
  brandSub: 'এইচআর প্ল্যাটফর্ম',
  navMain: 'মূল', navManage: 'ব্যবস্থাপনা', navSystem: 'সিস্টেম', navSelf: 'স্ব-সেবা',
  dashboard: 'ড্যাশবোর্ড', employees: 'কর্মী', attendance: 'উপস্থিতি', leave: 'ছুটি',
  payroll: 'বেতন', approvals: 'অনুমোদন', dailyReports: 'দৈনিক রিপোর্ট', bonuses: 'বোনাস',
  notices: 'নোটিশ', birthdays: 'জন্মদিন ও বর্ষপূর্তি', onboarding: 'অনবোর্ডিং',
  recruitment: 'নিয়োগ', performance: 'কর্মদক্ষতা', assets: 'সম্পদ', recognition: 'স্বীকৃতি',
  enps: 'eNPS জরিপ', helpdesk: 'এইচআর হেল্প ডেস্ক', expenses: 'খরচ', reports: 'রিপোর্ট ও বিশ্লেষণ',
  settings: 'সেটিংস', superadmin: 'প্ল্যাটফর্ম অ্যাডমিন', myPayslips: 'আমার বেতন স্লিপ',
  myAttendance: 'আমার উপস্থিতি', myLeave: 'আমার ছুটি', myDailyReports: 'আমার দৈনিক রিপোর্ট',
  myExpenses: 'আমার খরচ', myTickets: 'আমার টিকিট',
  login: 'প্রবেশ করুন', logout: 'লগ আউট', register: 'কোম্পানি অ্যাকাউন্ট খুলুন', email: 'ইমেইল',
  password: 'পাসওয়ার্ড', name: 'নাম', companyName: 'কোম্পানির নাম', phone: 'ফোন',
  submit: 'জমা দিন', cancel: 'বাতিল', save: 'সংরক্ষণ', add: 'যোগ করুন', edit: 'সম্পাদনা', delete: 'মুছুন',
  close: 'বন্ধ', search: 'খুঁজুন', filter: 'ফিল্টার', all: 'সব', actions: 'কাজ',
  status: 'অবস্থা', date: 'তারিখ', amount: 'টাকা', reason: 'কারণ', note: 'মন্তব্য', view: 'দেখুন',
  download: 'ডাউনলোড', export: 'এক্সপোর্ট', month: 'মাস', today: 'আজ', days: 'দিন',
  total: 'মোট', employee: 'কর্মী', present: 'উপস্থিত', absent: 'অনুপস্থিত', late: 'দেরি',
  active: 'সক্রিয়', resigned: 'রাজীনামা', pending: 'অপেক্ষমাণ', approved: 'অনুমোদিত',
  rejected: 'প্রত্যাখ্যাত', draft: 'খসড়া', processed: 'প্রক্রিয়াকৃত', paid: 'পরিশোধিত', open: 'খোলা',
  inProgress: 'চলমান', resolved: 'সমাধান', noData: 'এখনো কোনো তথ্য নেই', language: 'ভাষা',
  welcome: 'স্বাগতম', emailPlaceholder: 'you@company.com', demoAccounts: 'ডেমো অ্যাকাউন্ট',
  landTag: 'কর্মী, উপস্থিতি, বেতন ও উন্নয়নের এক প্ল্যাটফর্ম',
  landTitle: 'প্রতিটি বাংলাদেশি কোম্পানির জন্য সহজ ও পূর্ণাঙ্গ এইচআর',
  landLead: 'কর্মীর তথ্য, জিপিএস উপস্থিতি, ছুটি, ব্যাংক ও বিকাশ বেতন তালিকাসহ পে-রোল, দৈনিক রিপোর্ট রেটিং, মাসিক বোনাস ও স্বীকৃতি — সব এক জায়গায়, বাংলা ও ইংরেজিতে।',
  landStart: 'কোম্পানি খুলুন', landLogin: 'কোম্পানিতে প্রবেশ করুন',
  landF1: 'কর্মীর তথ্য', landF1d: 'প্রোফাইল, ডকুমেন্ট, কাস্টম ফিল্ড, অনবোর্ডিং চেকলিস্ট ও বিদায়ের হিসাব।',
  landF2: 'উপস্থিতি ও ছুটি', landF2d: 'জিপিএস/সেলফি/কিউআর চেক-ইন, জিওফেন্স সতর্কতা, ছুটির ব্যালেন্স ও অনুমোদন ইনবক্স।',
  landF3: 'বেতন', landF3d: 'উপস্থিতি থেকে বেতন, সেটিংসের কর/পিএফ, বেতন স্লিপ ও বিকাশ/ব্যাংক তালিকা এক্সপোর্ট।',
  landF4: 'দৈনিক রিপোর্ট ও বোনাস', landF4d: 'দৈনিক রিপোর্ট রেটিং, মাসের সেরা কর্মীর তালিকা ও বাজেট-নিয়ন্ত্রিত বোনাস।',
  landF5: 'নিয়োগ ও উন্নয়ন', landF5d: 'চাকরি, আবেদনকারী, কর্মদক্ষতা মূল্যায়ন, সম্পদ ও স্বীকৃতি এক ফ্লোতে।',
  landF6: 'নিরাপদ মাল্টি-টেন্যান্ট', landF6d: 'প্রতিটি কোম্পানির তথ্য আলাদা, ভূমিকা-ভিত্তিক অনুমতি, অডিট লগ ও বাংলা/ইংরেজি।',
  authLoginTitle: 'প্রবেশ করুন', authLoginSub: 'চালিয়ে যেতে আপনার কোম্পানি অ্যাকাউন্ট ব্যবহার করুন।',
  authRegisterTitle: 'কোম্পানি খুলুন', authRegisterSub: 'আপনার কোম্পানির জন্য একটি টেন্যান্ট ও অ্যাডমিন অ্যাকাউন্ট দিয়ে শুরু করুন।',
  haveAccount: 'আগে থেকে অ্যাকাউন্ট আছে?', noAccount: 'নতুন কোম্পানি?',
  signIn: 'প্রবেশ করুন', createAccount: 'কোম্পানি খুলুন',
  kpiEmployees: 'মোট কর্মী', kpiPresentToday: 'আজ উপস্থিত', kpiPending: 'অপেক্ষমাণ অনুমোদন',
  kpiOpenTickets: 'খোলা টিকিট', kpiPayroll: 'সর্বশেষ বেতন',
  headcount: 'বিভাগ অনুযায়ী কর্মী', attendanceTrend: 'উপস্থিতি — শেষ ৭ দিন',
  recentNotices: 'সাম্প্রতিক নোটিশ', quickActions: 'দ্রুত কাজ', celebrationsThisMonth: 'এ মাসের উৎসব',
  addEmployee: 'কর্মী যোগ করুন', code: 'কোড', department: 'বিভাগ', designation: 'পদবি',
  branch: 'শাখা', shift: 'শিফট', joiningDate: 'যোগদানের তারিখ', dob: 'জন্মতারিখ',
  employmentType: 'নিয়োগের ধরন', basic: 'মূল বেতন', houseRent: 'বাড়ি ভাড়া',
  medical: 'চিকিৎসা', transport: 'যাতায়াত', otherAllowance: 'অন্যান্য ভাতা',
  bankAccount: 'ব্যাংক অ্যাকাউন্ট', bkashNumber: 'বিকাশ নম্বর', statusLabel: 'অবস্থা',
  profile: 'প্রোফাইল', documents: 'ডকুমেন্ট', onboardingTasks: 'অনবোর্ডিং চেকলিস্ট',
  finalSettlement: 'চূড়ান্ত হিসাবের খসড়া', resign: 'রাজীনামা চিহ্নিত করুন', createLogin: 'কর্মীর লগইন তৈরি করুন',
  loginPassword: 'লগইন পাসওয়ার্ড', customFields: 'কাস্টম ফিল্ড', addCustomField: 'কাস্টম ফিল্ড যোগ করুন',
  fieldLabel: 'ফিল্ডের নাম', fieldType: 'ফিল্ডের ধরন', requiredField: 'আবশ্যক',
  addDocument: 'ডকুমেন্ট যোগ করুন', docTitle: 'ডকুমেন্টের নাম', fileName: 'ফাইলের নাম', addTask: 'কাজ যোগ করুন',
  owner: 'দায়িত্বপ্রাপ্ত', dueDate: 'শেষ তারিখ', markDone: 'সম্পন্ন করুন', done: 'সম্পন্ন',
  fullTime: 'পূর্ণকালীন', partTime: 'খণ্ডকালীন', contract: 'চুক্তিভিত্তিক', intern: 'ইন্টার্ন',
  checkIn: 'চেক-ইন', checkOut: 'চেক-আউট', manualEntry: 'ম্যানুয়াল উপস্থিতি', correctionRequest: 'সংশোধন আবেদন',
  todayAttendance: 'আজ', myAttendance: 'আমার উপস্থিতি', attendanceList: 'উপস্থিতির তালিকা',
  useMyLocation: 'আমার অবস্থান নিন', inOfficeConfirm: 'আমি অফিসে আছি', workFromHome: 'ঘর থেকে কাজ',
  time: 'সময়', method: 'পদ্ধতি', lateMin: 'দেরি (মিনিট)', noteOpt: 'মন্তব্য (ঐচ্ছিক)',
  requestCorrection: 'সংশোধন চান', newStatus: 'নতুন অবস্থা', reasonLabel: 'কারণ',
  selfieOptional: 'সেলফি/কিউআর রেফারেন্স (ঐচ্ছিক)',
  leaveType: 'ছুটির ধরন', fromDate: 'শুরুর তারিখ', toDate: 'শেষ তারিখ', applyLeave: 'ছুটির আবেদন',
  balance: 'ব্যালেন্স', allocated: 'বরাদ্দ', used: 'ব্যবহৃত', remaining: 'বাকি',
  myRequests: 'আমার আবেদন', allRequests: 'সব আবেদন', holidays: 'ছুটির দিন', addHoliday: 'ছুটির দিন যোগ করুন',
  createRun: 'বেতন রান তৈরি করুন', process: 'বেতন প্রক্রিয়া করুন', markPaid: 'পরিশোধিত চিহ্নিত করুন',
  payslip: 'বেতন স্লিপ', gross: 'মোট আয়', deductions: 'কর্তন', netPay: 'নিট প্রদেয়',
  overtime: 'ওভারটাইম', festivalBonus: 'উৎসব বোনাস', monthlyBonus: 'মাসিক বোনাস',
  absentDeduction: 'উপস্থিতি কর্তন', advanceDeduction: 'অগ্রিম বেতন আদায়',
  loanDeduction: 'ঋণের কিস্তি', tax: 'আয়কর', pf: 'প্রভিডেন্ট ফান্ড (কর্মী অংশ)',
  otherDeduction: 'অন্যান্য কর্তন', bonusesTitle: 'মাসিক বোনাস', awardBonus: 'বোনাস দিন',
  budgetAllocated: 'বাজেট বরাদ্দ', budgetSpent: 'ব্যয়', budgetRemaining: 'বাকি',
  budgetMonth: 'এ মাসের বোনাস বাজেট', bonusReason: 'কারণ / মন্তব্য', exportBank: 'ব্যাংক তালিকা এক্সপোর্ট',
  exportBkash: 'বিকাশ তালিকা এক্সপোর্ট', editItem: 'সংশোধন', runMonth: 'বেতনের মাস',
  advanceSalary: 'অগ্রিম বেতন', loan: 'ঋণ', requestAdvance: 'অগ্রিম চান', requestLoan: 'ঋণ চান',
  principal: 'আসল', installment: 'মাসিক কিস্তি', recoveryDone: 'আদায় হয়েছে',
  approvalsInbox: 'অনুমোদন ইনবক্স', approve: 'অনুমোদন', reject: 'প্রত্যাখ্যান', decided: 'সিদ্ধান্ত হয়েছে',
  type: 'ধরন', requester: 'আবেদনকারী', details: 'বিস্তারিত',
  submitReport: 'দৈনিক রিপোর্ট জমা দিন', reportContent: 'আজ আপনি কী করেছেন?', hoursWorked: 'কাজের ঘণ্টা',
  rateReport: 'রেটিং', stars: 'তারা', leaderboard: 'মাসের সেরা কর্মীর তালিকা',
  avgStars: 'গড় তারা', ratings: 'রেটিং', myRating: 'আমার রেটিং', rated: 'রেটিং হয়েছে', awaitingRating: 'রেটিং বাকি',
  addNotice: 'নোটিশ যোগ করুন', title: 'শিরোনাম', body: 'বার্তা', important: 'গুরুত্বপূর্ণ',
  markRead: 'পড়া হয়েছে চিহ্নিত করুন', readBy: 'পড়েছে', markNotRead: 'পড়া হয়নি', branchOptional: 'শাখা (ঐচ্ছিক)',
  birthdaysTab: 'জন্মদিন', anniversaries: 'কর্মজীবনের বার্ষিকী', years: 'বছর',
  pendingTasks: 'বাকি কাজ', allTasksDone: 'সব কাজ সম্পন্ন', employeesOnboarding: 'অনবোর্ডিং-এ থাকা কর্মী',
  jobs: 'চাকরির বিজ্ঞপ্তি', applicants: 'আবেদনকারী', addJob: 'চাকরি যোগ করুন', addApplicant: 'প্রার্থী যোগ করুন',
  jobTitle: 'চাকরির নাম', location: 'স্থান', description: 'বিবরণ', candidateName: 'প্রার্থীর নাম',
  cvUrl: 'সিভি লিংক', interviewAt: 'ইন্টারভিউ সময়', hire: 'নিয়োগ দিন', hired: 'নিয়োগপ্রাপ্ত', applied: 'আবেদন করেছে',
  interview: 'ইন্টারভিউ', offered: 'প্রস্তাব দেওয়া', rejectedC: 'বাতিল', openJob: 'খোলা', closedJob: 'বন্ধ',
  addReview: 'মূল্যায়ন যোগ করুন', period: 'সময়কাল', targets: 'লক্ষ্য', kpis: 'কেপিআই (কমা দিয়ে)',
  score: 'স্কোর (০-১০০)', feedback: 'ম্যানেজারের মতামত', reviewer: 'মূল্যায়নকারী',
  addAsset: 'সম্পদ যোগ করুন', assign: 'দায়িত্ব দিন', returnAsset: 'ফেরত', tag: 'সম্পদ ট্যাগ', assetType: 'ধরন',
  assignedTo: 'কে পেয়েছে', available: 'উপলব্ধ', assigned: 'বণ্টিত',
  giveRecognition: 'সহকর্মীকে ধন্যবাদ দিন', points: 'পয়েন্ট', recognise: 'স্বীকৃতি দিন',
  to: 'কে', from: 'কে থেকে', leaderboardR: 'স্বীকৃতির তালিকা',
  enpsTitle: 'মাসিক বেনামি eNPS জরিপ', enpsQuestion: 'কর্মস্থল হিসেবে এই কোম্পানি কতটা সুপারিশ করবেন? (০-১০)',
  enpsSubmit: 'বেনামে জমা দিন', enpsResult: 'eNPS ফলাফল', enpsAvg: 'গড় স্কোর', enpsScore: 'eNPS স্কোর',
  responses: 'উত্তর', byDepartment: 'বিভাগ অনুযায়ী', anonymousNote: 'উত্তর বেনামি। অ্যাডমিন শুধু গড় দেখে।',
  newTicket: 'টিকিট খুলুন', category: 'বিভাগ', subject: 'বিষয়', message: 'বার্তা', priority: 'গুরুত্ব',
  reply: 'উত্তর', sendReply: 'উত্তর পাঠান', ticketStatus: 'টিকিটের অবস্থা', salary: 'বেতন', documentsCat: 'ডকুমেন্ট', other: 'অন্যান্য',
  newExpense: 'খরচ যোগ করুন', expenseDate: 'খরচের তারিখ', categoryExp: 'খরচের ধরন',
  reportType: 'ডেটা সেট', columns: 'কলাম', sortBy: 'সাজান', runReport: 'রিপোর্ট চালান',
  saveReport: 'রিপোর্ট সংরক্ষণ', savedReports: 'সংরক্ষিত রিপোর্ট', rows: 'সারি', customReport: 'কাস্টম রিপোর্ট বিল্ডার',
  companyProfile: 'কোম্পানির প্রোফাইল', orgSetup: 'প্রতিষ্ঠান সেটআপ', payrollSettings: 'বেতন সেটিংস',
  taxSlabs: 'আয়কর স্ল্যাব', addSlab: 'স্ল্যাব যোগ করুন', upTo: 'সর্বোচ্চ (টাকা/বছর)', rate: 'হার %',
  pfEmployeeRate: 'পিএফ কর্মী হার %', pfCompanyRate: 'পিএফ কোম্পানি হার %', gratuityMonths: 'গ্র্যাচুইটি (মূল বেতনের মাস/বছর)',
  overtimeRate: 'ওভারটাইম হার (টাকা/ঘণ্টা)', lateDeduction: 'দেরি কর্তন (টাকা/দেরি দিন)',
  absentMode: 'অনুপস্থিতি কর্তন', absentDaily: 'দৈনিক (বেতন / ৩০)', absentOff: 'বন্ধ',
  bonusBudgetAllocated: 'মাসিক বোনাস বাজেট (টাকা)', saveSettings: 'সেটিংস সংরক্ষণ',
  branches: 'শাখা', departments: 'বিভাগ', designations: 'পদবি', shifts: 'শিফট',
  leaveTypes: 'ছুটির ধরন', annualQuota: 'বার্ষিক কোটা', paidLeave: 'বেতনসহ ছুটি',
  startTime: 'শুরুর সময়', endTime: 'শেষ সময়', graceMinutes: 'ছাড় (মিনিট)', weeklyOff: 'সাপ্তাহিক ছুটি (দিন নম্বর, ৫=শুক্র)',
  auditLogs: 'অডিট লগ', loginHistory: 'লগইন ইতিহাস', orgName: 'নাম', address: 'ঠিকানা',
  addBranch: 'শাখা যোগ করুন', addDept: 'বিভাগ যোগ করুন', addDesig: 'পদবি যোগ করুন', addShift: 'শিফট যোগ করুন', addLeaveType: 'ছুটির ধরন যোগ করুন',
  companies: 'কোম্পানি', plans: 'প্ল্যান', users: 'ব্যবহারকারী', suspend: 'স্থগিত', activate: 'সক্রিয় করুন',
  plan: 'প্ল্যান', maxEmployees: 'সর্বোচ্চ কর্মী', price: 'দাম (টাকা)',
  noPermission: 'আপনার এই কাজের অনুমতি নেই।',
  somethingWrong: 'কিছু ভুল হয়েছে।',
  confirmDelete: 'আপনি কি নিশ্চিত?',
  saved: 'সংরক্ষিত হয়েছে', emergencyContact: 'জরুরি যোগাযোগ', self: 'আমি',
  darkMode: 'ডার্ক মোড', lightMode: 'লাইট মোড', theme: 'থিম',
  financeTitle: 'কোম্পানির টাকার হিসাব — এ মাস', salaryThisMonth: 'এ মাসের বেতন (নিট)', bonusThisMonth: 'অনুমোদিত বোনাস',
  expensesThisMonth: 'অফিস খরচ', todayExpense: 'আজকের খরচ', dailyExpenseChart: 'দৈনিক অফিস খরচ — এ মাস',
  expenseChartNote: 'দিন অনুযায়ী অনুমোদিত খরচের দাবি', headcountByBranch: 'শাখা ও বিভাগ অনুযায়ী কর্মী', unassigned: 'নির্ধারিত নয়',
  editProfile: 'প্রোফাইল সম্পাদনা', deactivate: 'নিষ্ক্রিয় করুন', activateEmp: 'সক্রিয় করুন', photo: 'ছবি', uploadPhoto: 'ছবি আপলোড করুন',
  nid: 'জাতীয় পরিচয়পত্র (এনআইডি)', nidNumber: 'এনআইডি নম্বর', nidFront: 'এনআইডি সামনের দিক', nidBack: 'এনআইডি পেছনের দিক',
  upload: 'আপলোড', replace: 'বদলান', personalInfo: 'ব্যক্তিগত তথ্য', jobInfo: 'চাকরির তথ্য',
  salaryInfo: 'বেতন ও ভাতা', bankInfo: 'ব্যাংক ও মোবাইল ব্যাংকিং', changeHistory: 'পরিবর্তনের ইতিহাস',
  promotion: 'পদোন্নতি', transfer: 'বদলি', resignation: 'রাজীনামা', statusChange: 'অবস্থা পরিবর্তন',
  employeeHistory: 'পদোন্নতি ও রাজীনামার ইতিহাস', allChanges: 'সব পরিবর্তন', addNew: 'নতুন যোগ করুন',
  newDepartment: 'নতুন বিভাগের নাম', newDesignation: 'নতুন পদবির নাম', newBranch: 'নতুন শাখার নাম',
  profileHint: 'পদবি, বিভাগ বা শাখা বদলালে তা পরিবর্তনের ইতিহাসে সংরক্ষিত হয়।',
  allDepartments: 'সব বিভাগ', allBranches: 'সব শাখা', editHint: 'এই পরিবর্তনের কারণ লিখুন (ঐচ্ছিক)',
  savedProfile: 'প্রোফাইল সংরক্ষিত হয়েছে', noPhoto: 'এখনো আপলোড হয়নি',
  onTime: 'সময়মতো', monthView: 'মাস', dayView: 'দিন', allEmployees: 'সব কর্মী', allStatuses: 'সব অবস্থা',
  requestedCheckIn: 'যে সময় চেক-ইন করতে চান', requestedCheckOut: 'যে সময় চেক-আউট করতে চান', optional: 'ঐচ্ছিক',
  clickRowHint: 'সারিতে ক্লিক করলে নিচের ফর্মে সম্পাদনা করা যাবে।',
  giveLeave: 'ছুটি দিন (ম্যানুয়াল)', manualLeaveNote: 'অ্যাডমিন সরাসরি ছুটি লিখে দিতে পারেন। এটি অনুমোদিত হিসেবে সংরক্ষিত হয় এবং উপস্থিতি ও খসড়া বেতন হালনাগাদ হয়।',
  leaveGranted: 'ছুটি লিপিবদ্ধ হয়েছে',
  bloodGroup: 'রক্তের গ্রুপ', emergencyName: 'জরুরি যোগাযোগের নাম', emergencyRelation: 'সম্পর্ক',
  permanentEmp: 'স্থায়ী কর্মী', autoApproveExpenses: 'এই কর্মীর খরচ বিনা অনুমোদনে মঞ্জুর করুন (মালিকের অনুমতি)',
  manageOrg: 'বিভাগ · পদবি · শাখা', orgManageHint: 'কর্মী যোগ করার আগে এখানে বিভাগ, পদবি ও শাখা যোগ করুন।',
  moveToTrash: 'ট্র্যাশে পাঠান', deleteEmployee: 'কর্মী মুছুন', confirmTrashEmployee: 'এই কর্মীকে ট্র্যাশ বিনে পাঠাবেন? তথ্য নিরাপদ থাকবে এবং ফিরিয়ে আনা যাবে।',
  trashBin: 'ট্র্যাশ বিন', trashNote: 'মুছে ফেলা আইটেম ফিরিয়ে আনা বা স্থায়ীভাবে মুছতে পারবেন। বেতন ও টাকার রেকর্ড কখনো মুছে যায় না।',
  restore: 'ফিরিয়ে আনুন', deleteForever: 'স্থায়ীভাবে মুছুন', confirmDeleteForever: 'স্থায়ীভাবে মুছবেন? এটি আর ফেরানো যাবে না।',
  deletedAt: 'মুছে ফেলার সময়', trashEmpty: 'ট্র্যাশ খালি', inactiveOnly: 'নিষ্ক্রিয়',
  paid: 'বেতনসহ', unpaid: 'বেতনবিহীন', payType: 'বেতনসহ বা বেতনবিহীন', paidLeaveOpt: 'বেতনসহ ছুটি', unpaidLeaveOpt: 'বেতনবিহীন ছুটি',
  permanentOnlyUnpaid: 'শুধু স্থায়ী কর্মীরা বেতনবিহীন ছুটির আবেদন করতে পারবেন। ম্যানেজমেন্ট সরাসরি বেতনবিহীন ছুটি দিতে পারবেন।',
  reasonRequired: 'কারণ আবশ্যক', statusNote: 'অবস্থা',
  bulkBonus: 'বাল্ক বোনাস', eidBonus: 'ঈদ বোনাস', regularBonus: 'মাসিক বোনাস', bonusKind: 'বোনাসের ধরন',
  fixedBonus: 'নির্দিষ্ট টাকা', percentBonus: 'মূল বেতনের শতাংশ', percent: 'শতাংশ (%)', amountOrPercent: 'টাকা (৳) / শতাংশ (%)',
  selectEmployees: 'কর্মী নির্বাচন করুন', selectAll: 'সবাইকে বাছুন', bonusCalc: 'বোনাস মূল বেতনের ওপর হিসাব হয়',
  bonusAllHint: 'সবাইকে একই বোনাস দিতে "সব কর্মী" বাছুন, অথবা বাল্ক বোনাসে ১ বা একাধিক কর্মী বাছুন।',
  autoApproveNote: 'মালিক / পার্টনারের খরচ স্বয়ংক্রিয়ভাবে অনুমোদিত হয়। মালিকের অনুমতি পাওয়া কর্মীর খরচেও অনুমোদন লাগে না।',
  autoApproved: 'স্বয়ংক্রিয় অনুমোদিত',
  navExec: 'নির্বাহী', ceoPanel: 'সিইও প্যানেল', ceoTitle: 'সিইও প্যানেল',
  ceoSubtitle: 'সিইও ও ম্যানেজমেন্টের জন্য পুরো কোম্পানির সারসংক্ষেপ।',
  ceoOnProbation: 'প্রবেশনকালীন', ceoUnmarked: 'উপস্থিতি নেয়া হয়নি', ceoPendingByType: 'ধরন অনুযায়ী অপেক্ষমাণ অনুমোদন',
  ceoPayrollThisMonth: 'এ মাসের বেতন', ceoBonusApproved: 'অনুমোদিত বোনাস', ceoExpenseThisMonth: 'এ মাসের খরচ',
  ceoAdvanceApproved: 'অনুমোদিত অগ্রিম', ceoLoanOutstanding: 'বাকি ঋণ', ceoBudget: 'বোনাস বাজেট',
  ceoByDesignation: 'পদবি অনুযায়ী কর্মী', ceoByBranch: 'শাখা অনুযায়ী কর্মী',
  ceoEngagement: 'কর্মী সম্পৃক্ততা', ceoEnpsScore: 'eNPS স্কোর', ceoEmployees: 'জন কর্মী',
  ceoTopPerformers: 'সেরা কর্মীরা', ceoRecentJoiners: 'নতুন যোগদানকারী', ceoCelebrations: 'জন্মদিন ও বর্ষপূর্তি',
  ceoPoints: 'পয়েন্ট', ceoAwards: 'স্বীকৃতি', ceoNoAccess: 'সিইও প্যানেল শুধু সিইও ও ম্যানেজমেন্টের জন্য।',
  ceoApprovals: 'অনুমোদন', ceoLeaveThisMonth: 'এ মাসের ছুটি', ceoUnpaidLeaves: 'বেতনবিহীন',
  ceoAttendanceToday: 'আজকের উপস্থিতি', ceoGross: 'মোট', ceoNet: 'নিট',
};

const dict = { en, bn };

const LangCtx = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState('en');
  useEffect(() => {
    const saved = localStorage.getItem('hrm_lang');
    if (saved === 'bn' || saved === 'en') setLangState(saved);
  }, []);
  const setLang = (l) => {
    setLangState(l);
    localStorage.setItem('hrm_lang', l);
    document.documentElement.lang = l;
  };
  const t = (key) => dict[lang]?.[key] ?? en[key] ?? key;

  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const fmtNum = (n, digits) => Number(n || 0).toLocaleString(locale, digits !== undefined ? { minimumFractionDigits: digits, maximumFractionDigits: digits } : {});
  const fmtMoney = (minor) => `৳ ${(Number(minor || 0) / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fmtMoneyPlain = (taka) => `৳ ${Number(taka || 0).toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  const fmtDate = (s) => {
    if (!s) return '-';
    const iso = String(s).slice(0, 10);
    return iso;
  };
  const fmtTime = (s) => {
    if (!s) return '-';
    try {
      return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
        timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hour12: true,
      }).format(new Date(s));
    } catch { return '-'; }
  };

  return (
    <LangCtx.Provider value={{ lang, setLang, t, fmtNum, fmtMoney, fmtMoneyPlain, fmtDate, fmtTime }}>
      {children}
    </LangCtx.Provider>
  );
}

export function useT() {
  const ctx = useContext(LangCtx);
  if (!ctx) throw new Error('useT must be used inside LangProvider');
  return ctx;
}
