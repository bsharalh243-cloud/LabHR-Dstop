import type {
  Account,
  InventoryItem,
  JournalEntry,
  JournalLine,
  PurchaseOrderLine,
  StockDocumentType,
  StockMovement,
  Voucher,
  Warehouse,
} from '../types/erp';
import type { HRDatabase } from '../types/hr';

const ROUND2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function isPostingStatus(status: JournalEntry['Status']): boolean {
  return status === 'مرحّل' || status === 'معكوس';
}

export function computeJournalTotals(lines: Array<Pick<JournalLine, 'Debit' | 'Credit'>>): {
  totalDebit: number;
  totalCredit: number;
  difference: number;
  isBalanced: boolean;
} {
  let debit = 0;
  let credit = 0;
  for (const l of lines) {
    debit += Number(l.Debit) || 0;
    credit += Number(l.Credit) || 0;
  }
  const totalDebit = ROUND2(debit);
  const totalCredit = ROUND2(credit);
  const difference = ROUND2(Math.abs(totalDebit - totalCredit));
  return {
    totalDebit,
    totalCredit,
    difference,
    isBalanced: totalDebit > 0 && difference < 0.01,
  };
}

export function validateJournalForPosting(
  entry: JournalEntry,
  accounts: Account[]
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (entry.Status !== 'مسودة') {
    errors.push('القيد مرحّل أو معكوس بالفعل ولا يمكن ترحيله مرة أخرى.');
  }
  if (!entry.lines || entry.lines.length < 2) {
    errors.push('يجب أن يحتوي القيد المزدوج على سطرين على الأقل (مدين ودائن).');
  }
  const accMap = new Map(accounts.map((a) => [a.AccountID, a]));
  for (const line of entry.lines) {
    const acc = accMap.get(line.AccountID);
    if (!acc) {
      errors.push(`الحساب رقم #${line.AccountID} غير موجود في دليل الحسابات.`);
    } else if (!acc.IsPostable) {
      errors.push(`الحساب «${acc.AccountName}» حساب رئيسي غير قابل للترحيل المباشر.`);
    } else if (acc.Status !== 'نشط') {
      errors.push(`الحساب «${acc.AccountName}» موقوف ولا يقبل الترحيل.`);
    }
    if ((Number(line.Debit) || 0) < 0 || (Number(line.Credit) || 0) < 0) {
      errors.push('لا يسمح بقيم سالبة في المدين أو الدائن.');
    }
  }
  const totals = computeJournalTotals(entry.lines);
  if (totals.totalDebit <= 0) {
    errors.push('إجمالي القيد يجب أن يكون أكبر من صفر.');
  } else if (!totals.isBalanced) {
    errors.push(
      `القيد غير متوازن (المدين: ${totals.totalDebit} ≠ الدائن: ${totals.totalCredit} — الفرق: ${totals.difference}).`
    );
  }
  return { ok: errors.length === 0, errors };
}

/** حساب رصيد الحساب من الرصيد الافتتاحي والقيود المرحلة فقط */
export function computeAccountBalance(account: Account, journalEntries: JournalEntry[]): number {
  let debitSum = 0;
  let creditSum = 0;
  for (const je of journalEntries) {
    if (!isPostingStatus(je.Status)) continue;
    for (const line of je.lines) {
      if (line.AccountID !== account.AccountID) continue;
      debitSum += Number(line.Debit) || 0;
      creditSum += Number(line.Credit) || 0;
    }
  }
  const opening = Number(account.OpeningBalance) || 0;
  if (account.AccountNature === 'مدين') {
    return ROUND2(opening + debitSum - creditSum);
  }
  return ROUND2(opening + creditSum - debitSum);
}

export interface TrialBalanceRow {
  accountId: number;
  accountCode: string;
  accountName: string;
  accountType: Account['AccountType'];
  nature: Account['AccountNature'];
  debitBalance: number;
  creditBalance: number;
  netBalance: number;
}

export function computeTrialBalance(
  accounts: Account[],
  journalEntries: JournalEntry[]
): {
  rows: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
} {
  const postable = accounts
    .filter((a) => a.IsPostable)
    .sort((a, b) => a.AccountCode.localeCompare(b.AccountCode));

  const rows: TrialBalanceRow[] = [];
  let totalDebit = 0;
  let totalCredit = 0;

  for (const acc of postable) {
    const bal = computeAccountBalance(acc, journalEntries);
    if (Math.abs(bal) < 0.005) continue;
    const isNaturalDebit = acc.AccountNature === 'مدين';
    let debitBalance = 0;
    let creditBalance = 0;
    if (isNaturalDebit) {
      if (bal >= 0) debitBalance = bal;
      else creditBalance = Math.abs(bal);
    } else {
      if (bal >= 0) creditBalance = bal;
      else debitBalance = Math.abs(bal);
    }
    totalDebit += debitBalance;
    totalCredit += creditBalance;
    rows.push({
      accountId: acc.AccountID,
      accountCode: acc.AccountCode,
      accountName: acc.AccountName,
      accountType: acc.AccountType,
      nature: acc.AccountNature,
      debitBalance: ROUND2(debitBalance),
      creditBalance: ROUND2(creditBalance),
      netBalance: bal,
    });
  }

  const td = ROUND2(totalDebit);
  const tc = ROUND2(totalCredit);
  return {
    rows,
    totalDebit: td,
    totalCredit: tc,
    isBalanced: Math.abs(td - tc) < 0.05,
  };
}

export interface FinancialStatementsSummary {
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  totalRevenue: number;
  totalExpenses: number;
  netIncome: number;
  balanceSheetBalanced: boolean;
  assetsByAccount: Array<{ name: string; code: string; balance: number }>;
  liabilitiesByAccount: Array<{ name: string; code: string; balance: number }>;
  equityByAccount: Array<{ name: string; code: string; balance: number }>;
  revenueByAccount: Array<{ name: string; code: string; balance: number }>;
  expensesByAccount: Array<{ name: string; code: string; balance: number }>;
}

export function computeFinancialStatements(
  accounts: Account[],
  journalEntries: JournalEntry[]
): FinancialStatementsSummary {
  const assetsByAccount: Array<{ name: string; code: string; balance: number }> = [];
  const liabilitiesByAccount: Array<{ name: string; code: string; balance: number }> = [];
  const equityByAccount: Array<{ name: string; code: string; balance: number }> = [];
  const revenueByAccount: Array<{ name: string; code: string; balance: number }> = [];
  const expensesByAccount: Array<{ name: string; code: string; balance: number }> = [];

  let totalAssets = 0;
  let totalLiabilities = 0;
  let totalEquity = 0;
  let totalRevenue = 0;
  let totalExpenses = 0;

  for (const acc of accounts.filter((a) => a.IsPostable)) {
    const balance = computeAccountBalance(acc, journalEntries);
    const entry = { name: acc.AccountName, code: acc.AccountCode, balance };
    if (acc.AccountType === 'أصول') {
      totalAssets += balance;
      if (Math.abs(balance) > 0.005) assetsByAccount.push(entry);
    } else if (acc.AccountType === 'خصوم') {
      totalLiabilities += balance;
      if (Math.abs(balance) > 0.005) liabilitiesByAccount.push(entry);
    } else if (acc.AccountType === 'حقوق ملكية') {
      totalEquity += balance;
      if (Math.abs(balance) > 0.005) equityByAccount.push(entry);
    } else if (acc.AccountType === 'إيرادات') {
      totalRevenue += balance;
      if (Math.abs(balance) > 0.005) revenueByAccount.push(entry);
    } else {
      totalExpenses += balance;
      if (Math.abs(balance) > 0.005) expensesByAccount.push(entry);
    }
  }

  const netIncome = ROUND2(totalRevenue - totalExpenses);
  const ta = ROUND2(totalAssets);
  const tl = ROUND2(totalLiabilities);
  const te = ROUND2(totalEquity);
  return {
    totalAssets: ta,
    totalLiabilities: tl,
    totalEquity: te,
    totalRevenue: ROUND2(totalRevenue),
    totalExpenses: ROUND2(totalExpenses),
    netIncome,
    balanceSheetBalanced: Math.abs(ta - (tl + te + netIncome)) < 0.05,
    assetsByAccount,
    liabilitiesByAccount,
    equityByAccount,
    revenueByAccount,
    expensesByAccount,
  };
}

export interface LedgerEntryRow {
  journalId: number;
  journalNo: string;
  date: string;
  entryType: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export function computeAccountLedger(
  account: Account,
  journalEntries: JournalEntry[]
): { openingBalance: number; rows: LedgerEntryRow[]; closingBalance: number } {
  const posted = journalEntries
    .filter((je) => isPostingStatus(je.Status))
    .sort((a, b) => a.JournalDate.localeCompare(b.JournalDate) || a.JournalID - b.JournalID);

  let running = ROUND2(account.OpeningBalance);
  const rows: LedgerEntryRow[] = [];
  for (const je of posted) {
    for (const line of je.lines) {
      if (line.AccountID !== account.AccountID) continue;
      const d = ROUND2(line.Debit);
      const c = ROUND2(line.Credit);
      running =
        account.AccountNature === 'مدين' ? ROUND2(running + d - c) : ROUND2(running + c - d);
      rows.push({
        journalId: je.JournalID,
        journalNo: je.JournalNo,
        date: je.JournalDate,
        entryType: je.EntryType,
        description: line.Memo || je.Description,
        debit: d,
        credit: c,
        runningBalance: running,
      });
    }
  }
  return {
    openingBalance: ROUND2(account.OpeningBalance),
    rows,
    closingBalance: running,
  };
}

export function createReverseJournalEntry(
  original: JournalEntry,
  nextId: number,
  nextNo: string,
  reverseDate: string,
  userName: string
): JournalEntry {
  const nextLines: JournalLine[] = original.lines.map((l, idx) => ({
    JournalDetailID: nextId * 100 + idx + 1,
    JournalID: nextId,
    AccountID: l.AccountID,
    CostCenter: l.CostCenter,
    ProjectID: l.ProjectID,
    Debit: ROUND2(l.Credit),
    Credit: ROUND2(l.Debit),
    Memo: `عكس: ${l.Memo || original.Description}`,
  }));
  return {
    JournalID: nextId,
    JournalNo: nextNo,
    JournalDate: reverseDate,
    EntryType: 'عكسي',
    SourceModule: 'المحاسبة العامة',
    ReferenceNo: original.JournalNo,
    Description: `قيد عكسي للقيد المرحّل رقم ${original.JournalNo} (${original.Description})`,
    Status: 'مرحّل',
    CreatedBy: userName,
    ApprovedBy: userName,
    PostedAt: `${reverseDate} ${new Date().toISOString().slice(11, 16)}`,
    ReversedJournalID: original.JournalID,
    lines: nextLines,
  };
}

export function createJournalFromVoucher(
  voucher: Voucher,
  nextJournalId: number,
  nextJournalNo: string,
  userName: string,
  postedAt: string
): JournalEntry {
  const amount = ROUND2(voucher.Amount);
  const isReceipt = voucher.VoucherKind === 'قبض';
  const entryType =
    voucher.VoucherKind === 'قبض'
      ? 'سند قبض'
      : voucher.VoucherKind === 'صرف'
        ? 'سند صرف'
        : 'سند تسوية';
  const lines: JournalLine[] = isReceipt
    ? [
        {
          JournalDetailID: nextJournalId * 100 + 1,
          JournalID: nextJournalId,
          AccountID: voucher.CashAccountID,
          CostCenter: voucher.CostCenter,
          ProjectID: voucher.ProjectID,
          Debit: amount,
          Credit: 0,
          Memo: `${voucher.Description || voucher.Counterparty}`,
        },
        {
          JournalDetailID: nextJournalId * 100 + 2,
          JournalID: nextJournalId,
          AccountID: voucher.OffsetAccountID,
          CostCenter: voucher.CostCenter,
          ProjectID: voucher.ProjectID,
          Debit: 0,
          Credit: amount,
          Memo: `${voucher.Description || voucher.Counterparty}`,
        },
      ]
    : [
        {
          JournalDetailID: nextJournalId * 100 + 1,
          JournalID: nextJournalId,
          AccountID: voucher.OffsetAccountID,
          CostCenter: voucher.CostCenter,
          ProjectID: voucher.ProjectID,
          Debit: amount,
          Credit: 0,
          Memo: `${voucher.Description || voucher.Counterparty}`,
        },
        {
          JournalDetailID: nextJournalId * 100 + 2,
          JournalID: nextJournalId,
          AccountID: voucher.CashAccountID,
          CostCenter: voucher.CostCenter,
          ProjectID: voucher.ProjectID,
          Debit: 0,
          Credit: amount,
          Memo: `${voucher.Description || voucher.Counterparty}`,
        },
      ];

  return {
    JournalID: nextJournalId,
    JournalNo: nextJournalNo,
    JournalDate: voucher.VoucherDate,
    EntryType: entryType,
    SourceModule: 'السندات المالية',
    ReferenceNo: voucher.VoucherNo,
    Description: `${entryType} ${voucher.VoucherNo} — ${voucher.Counterparty}: ${voucher.Description}`,
    Status: 'مرحّل',
    CreatedBy: userName,
    ApprovedBy: userName,
    PostedAt: postedAt,
    lines,
  };
}

/** توليد قيد يومي مزدوج متوازن من مسير الرواتب الشهري النشط */
export function createPayrollJournalEntry(
  db: HRDatabase,
  month: string,
  nextJournalId: number,
  nextJournalNo: string,
  userName: string
): { entry: JournalEntry | null; error?: string } {
  const rows = db.payroll.filter((p) => p.PayrollMonth === month);
  if (rows.length === 0) {
    return { entry: null, error: `لا يوجد مسير رواتب للشهر ${month}.` };
  }
  const accounts = db.accounts ?? [];
  const findAcc = (code: string, fallbackType: Account['AccountType']) =>
    accounts.find((a) => a.AccountCode === code && a.IsPostable) ??
    accounts.find((a) => a.AccountType === fallbackType && a.IsPostable);

  const salExpAcc = findAcc('5110', 'مصروفات');
  const allowExpAcc = findAcc('5120', 'مصروفات') ?? salExpAcc;
  const otExpAcc = findAcc('5130', 'مصروفات') ?? salExpAcc;
  const payrollPayableAcc = findAcc('2120', 'خصوم');
  const loansRecAcc = findAcc('1140', 'أصول') ?? payrollPayableAcc;
  const dedRecoveryAcc = findAcc('4200', 'إيرادات') ?? salExpAcc;

  if (!salExpAcc || !payrollPayableAcc) {
    return { entry: null, error: 'يرجى التأكد من وجود حساب مصروف الرواتب وحساب الرواتب المستحقة في دليل الحسابات.' };
  }

  let totalBasicAndBonus = 0;
  let totalAllowances = 0;
  let totalOvertime = 0;
  let totalLoans = 0;
  let totalDeductions = 0;
  let totalNet = 0;

  for (const p of rows) {
    totalBasicAndBonus += (p.BasicSalary || 0) + (p.BonusesAmount || 0);
    totalAllowances += p.TotalAllowances || 0;
    totalOvertime += p.OvertimePay || 0;
    totalLoans += p.LoanInstallment || 0;
    totalDeductions +=
      (p.AbsenceDeduction || 0) +
      (p.LateDeduction || 0) +
      (p.UnpaidLeaveDeduction || 0) +
      (p.PenaltiesAmount || 0) +
      (p.CustomDeductionsAmount || 0);
    totalNet += p.NetSalary || 0;
  }

  const lines: JournalLine[] = [];
  let seq = 1;
  const addLine = (accountId: number, debit: number, credit: number, memo: string) => {
    const d = ROUND2(debit);
    const c = ROUND2(credit);
    if (d <= 0 && c <= 0) return;
    lines.push({
      JournalDetailID: nextJournalId * 100 + seq++,
      JournalID: nextJournalId,
      AccountID: accountId,
      CostCenter: 'الموارد البشرية',
      ProjectID: null,
      Debit: d,
      Credit: c,
      Memo: memo,
    });
  };

  addLine(salExpAcc.AccountID, totalBasicAndBonus, 0, `رواتب أساسية ومكافآت شهر ${month}`);
  addLine(allowExpAcc!.AccountID, totalAllowances, 0, `بدلات الموظفين شهر ${month}`);
  addLine(otExpAcc!.AccountID, totalOvertime, 0, `أجور العمل الإضافي شهر ${month}`);
  addLine(loansRecAcc!.AccountID, 0, totalLoans, `استرداد أقساط السلف شهر ${month}`);
  addLine(dedRecoveryAcc!.AccountID, 0, totalDeductions, `استقطاعات الغياب والتأخير والجزاءات شهر ${month}`);
  addLine(payrollPayableAcc.AccountID, 0, totalNet, `صافي الرواتب المستحقة للصرف شهر ${month}`);

  // Adjust exact rounding difference (if any halala) on payable line
  const totals = computeJournalTotals(lines);
  if (Math.abs(totals.totalDebit - totals.totalCredit) > 0) {
    const diff = ROUND2(totals.totalDebit - totals.totalCredit);
    const lastPayable = lines.find((l) => l.AccountID === payrollPayableAcc.AccountID && l.Credit > 0);
    if (lastPayable) {
      lastPayable.Credit = ROUND2(lastPayable.Credit + diff);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  return {
    entry: {
      JournalID: nextJournalId,
      JournalNo: nextJournalNo,
      JournalDate: today,
      EntryType: 'رواتب',
      SourceModule: 'مسير الرواتب',
      ReferenceNo: `PAY-${month}`,
      Description: `قيد استحقاق وترحيل مسير رواتب شهر ${month} (${rows.length} موظفين)`,
      Status: 'مرحّل',
      CreatedBy: userName,
      ApprovedBy: userName,
      PostedAt: `${today} ${new Date().toISOString().slice(11, 16)}`,
      lines,
    },
  };
}

export function recomputePurchaseOrderTotals(
  lines: PurchaseOrderLine[],
  discountAmount: number,
  taxRate: number
): { SubTotal: number; DiscountAmount: number; TaxAmount: number; NetTotal: number } {
  const SubTotal = ROUND2(lines.reduce((s, l) => s + (Number(l.Quantity) || 0) * (Number(l.UnitPrice) || 0), 0));
  const safeDiscount = Math.max(0, Math.min(ROUND2(discountAmount), SubTotal));
  const taxable = ROUND2(SubTotal - safeDiscount);
  const safeRate = Math.max(0, Number(taxRate) || 0);
  const TaxAmount = ROUND2(taxable * (safeRate / 100));
  const NetTotal = ROUND2(taxable + TaxAmount);
  return { SubTotal, DiscountAmount: safeDiscount, TaxAmount, NetTotal };
}

export function isInboundDocType(docType: StockDocumentType): boolean {
  return (
    docType === 'استلام مخزني' ||
    docType === 'إرجاع للمخزن' ||
    docType === 'تسوية زيادة' ||
    docType === 'استلام من مشروع'
  );
}

export function isOutboundDocType(docType: StockDocumentType): boolean {
  return (
    docType === 'صرف مخزني' ||
    docType === 'تسوية عجز' ||
    docType === 'مرتجع للمورد' ||
    docType === 'صرف لمشروع'
  );
}

/** حساب رصيد الصنف من الحركات المرحلة فقط (يُمنع تعديل الرصيد يدوياً) */
export function computeStockBalanceByItem(
  itemId: number,
  movements: StockMovement[],
  warehouseId?: number | null
): number {
  let qty = 0;
  for (const m of movements) {
    if (m.ItemID !== itemId) continue;
    if (m.Status !== 'مرحّل') continue;
    const q = Number(m.Quantity) || 0;
    if (m.DocType === 'تحويل بين مخزنين') {
      if (warehouseId === undefined || warehouseId === null) {
        // net change across all warehouses is 0
        continue;
      }
      if (m.SourceWarehouseID === warehouseId) qty -= q;
      if (m.TargetWarehouseID === warehouseId) qty += q;
    } else if (isInboundDocType(m.DocType)) {
      if (warehouseId === undefined || warehouseId === null || m.TargetWarehouseID === warehouseId) {
        qty += q;
      }
    } else if (isOutboundDocType(m.DocType)) {
      if (warehouseId === undefined || warehouseId === null || m.SourceWarehouseID === warehouseId) {
        qty -= q;
      }
    }
  }
  return ROUND2(qty);
}

export function validateSupplyVoucherNumber(
  voucherNumber: string,
  existingMovements: Array<Pick<StockMovement, 'DocNo'>>
): { ok: boolean; errors: string[] } {
  const normalized = voucherNumber.trim().toLowerCase();
  const errors: string[] = [];
  if (!normalized) {
    errors.push('يجب إدخال رقم سند التوريد يدوياً.');
  } else if (existingMovements.some((movement) => movement.DocNo.trim().toLowerCase() === normalized)) {
    errors.push(`رقم سند التوريد «${voucherNumber.trim()}» مستخدم سابقاً.`);
  }
  return { ok: errors.length === 0, errors };
}

export function validateStockMovement(
  movement: Pick<
    StockMovement,
    'DocType' | 'ItemID' | 'Quantity' | 'SourceWarehouseID' | 'TargetWarehouseID'
  >,
  existingMovements: StockMovement[]
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!movement.ItemID) errors.push('يجب اختيار صنف صحيح.');
  if ((Number(movement.Quantity) || 0) <= 0) {
    errors.push('الكمية يجب أن تكون أكبر من صفر (يُمنع الصفر والسالب).');
  }
  if (movement.DocType === 'تحويل بين مخزنين') {
    if (!movement.SourceWarehouseID || !movement.TargetWarehouseID) {
      errors.push('التحويل يتطلب تحديد المخزن المصدر والمخزن المستلم.');
    } else if (movement.SourceWarehouseID === movement.TargetWarehouseID) {
      errors.push('المخزن المصدر والمخزن المستلم لا يمكن أن يكونا متطابقين.');
    }
  } else if (isInboundDocType(movement.DocType) && !movement.TargetWarehouseID) {
    errors.push('مستند الاستلام يتطلب تحديد المخزن المستلم.');
  } else if (isOutboundDocType(movement.DocType) && !movement.SourceWarehouseID) {
    errors.push('مستند الصرف يتطلب تحديد المخزن المصدر.');
  }

  if (
    errors.length === 0 &&
    (isOutboundDocType(movement.DocType) || movement.DocType === 'تحويل بين مخزنين') &&
    movement.SourceWarehouseID
  ) {
    const available = computeStockBalanceByItem(
      movement.ItemID,
      existingMovements,
      movement.SourceWarehouseID
    );
    if (available < movement.Quantity) {
      errors.push(
        `الرصيد المتاح غير كافٍ في المخزن المصدر (المتاح: ${available}، المطلوب: ${movement.Quantity}).`
      );
    }
  }
  return { ok: errors.length === 0, errors };
}

export interface InventoryItemSummary {
  item: InventoryItem;
  totalQty: number;
  totalValue: number;
  byWarehouse: Array<{ warehouseId: number; warehouseName: string; qty: number }>;
  isLowStock: boolean;
  isOutOfStock: boolean;
}

export function computeInventorySummary(
  items: InventoryItem[],
  warehouses: Warehouse[],
  movements: StockMovement[]
): {
  rows: InventoryItemSummary[];
  totalValue: number;
  lowStockCount: number;
  outOfStockCount: number;
} {
  let totalValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const rows: InventoryItemSummary[] = items.map((item) => {
    const byWarehouse = warehouses.map((wh) => ({
      warehouseId: wh.WarehouseID,
      warehouseName: wh.WarehouseName,
      qty: computeStockBalanceByItem(item.ItemID, movements, wh.WarehouseID),
    }));
    const totalQty = computeStockBalanceByItem(item.ItemID, movements);
    const val = ROUND2(totalQty * (item.UnitCost || 0));
    const isOutOfStock = totalQty <= 0;
    const isLowStock = totalQty < item.MinQty;
    totalValue += val;
    if (isOutOfStock) outOfStockCount++;
    else if (isLowStock) lowStockCount++;
    return {
      item,
      totalQty,
      totalValue: val,
      byWarehouse,
      isLowStock,
      isOutOfStock,
    };
  });

  return {
    rows,
    totalValue: ROUND2(totalValue),
    lowStockCount,
    outOfStockCount,
  };
}
