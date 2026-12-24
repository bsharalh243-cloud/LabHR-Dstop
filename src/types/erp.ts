export type AccountType = 'أصول' | 'خصوم' | 'حقوق ملكية' | 'إيرادات' | 'مصروفات';
export type AccountNature = 'مدين' | 'دائن';

export interface Account {
  AccountID: number;
  AccountCode: string;
  AccountName: string;
  ParentAccountID: number | null;
  AccountType: AccountType;
  AccountNature: AccountNature;
  Level: number;
  IsPostable: boolean;
  OpeningBalance: number;
  Status: 'نشط' | 'موقوف';
  Notes: string;
}

export type JournalEntryType =
  | 'يدوي'
  | 'رواتب'
  | 'سند قبض'
  | 'سند صرف'
  | 'سند تسوية'
  | 'مشتريات'
  | 'عكسي';

export interface JournalLine {
  JournalDetailID: number;
  JournalID: number;
  AccountID: number;
  CostCenter: string;
  ProjectID: number | null;
  Debit: number;
  Credit: number;
  Memo: string;
}

export interface JournalEntry {
  JournalID: number;
  JournalNo: string;
  JournalDate: string; // YYYY-MM-DD
  EntryType: JournalEntryType;
  SourceModule: string;
  ReferenceNo: string;
  Description: string;
  Status: 'مسودة' | 'مرحّل' | 'معكوس';
  CreatedBy: string;
  ApprovedBy: string;
  PostedAt: string;
  ReversedJournalID?: number | null;
  lines: JournalLine[];
}

export type VoucherKind = 'قبض' | 'صرف' | 'تسوية';
export type PaymentMethod = 'نقدي' | 'تحويل بنكي' | 'شيك' | 'بطاقة';

export interface Voucher {
  VoucherID: number;
  VoucherNo: string;
  VoucherKind: VoucherKind;
  VoucherDate: string;
  Counterparty: string;
  Amount: number;
  Currency: string;
  PaymentMethod: PaymentMethod;
  CashAccountID: number;
  OffsetAccountID: number;
  ProjectID: number | null;
  CostCenter: string;
  SupportingRef: string;
  Description: string;
  Status: 'مسودة' | 'مرحّل' | 'ملغي';
  CreatedBy: string;
  ApprovedBy: string;
  PostedJournalID: number | null;
  Notes: string;
}

export interface Supplier {
  SupplierID: number;
  SupplierCode: string;
  SupplierName: string;
  Phone: string;
  Email: string;
  Address: string;
  TaxNo: string;
  ContactPerson: string;
  Status: 'نشط' | 'موقوف';
  Notes: string;
}

export type PurchaseOrderStatus =
  | 'مسودة'
  | 'معتمد'
  | 'مستلم جزئياً'
  | 'مستلم بالكامل'
  | 'مفوتر'
  | 'ملغي';

export interface PurchaseOrderLine {
  PurchaseDetailID: number;
  PurchaseID: number;
  ItemID: number;
  Quantity: number;
  ReceivedQty: number;
  Unit: string;
  UnitPrice: number;
  LineTotal: number;
}

export interface PurchaseOrder {
  PurchaseID: number;
  PurchaseNo: string;
  OrderDate: string;
  SupplierID: number;
  ProjectID: number | null;
  CostCenter: string;
  Status: PurchaseOrderStatus;
  SubTotal: number;
  DiscountAmount: number;
  TaxRate: number;
  TaxAmount: number;
  NetTotal: number;
  InvoiceRef: string;
  PostedJournalID: number | null;
  Notes: string;
  lines: PurchaseOrderLine[];
}

export interface Warehouse {
  WarehouseID: number;
  WarehouseCode: string;
  WarehouseName: string;
  Location: string;
  ManagerName: string;
  Status: 'نشط' | 'موقوف';
  Notes: string;
}

export interface InventoryItem {
  ItemID: number;
  ItemCode: string;
  ItemName: string;
  Category: string;
  Unit: string;
  MinQty: number;
  MaxQty: number;
  UnitCost: number;
  Status: 'نشط' | 'موقوف';
  Description: string;
  Notes: string;
}

export type StockDocumentType =
  | 'استلام مخزني'
  | 'صرف مخزني'
  | 'إرجاع للمخزن'
  | 'تحويل بين مخزنين'
  | 'تسوية زيادة'
  | 'تسوية عجز'
  | 'مرتجع للمورد'
  | 'صرف لمشروع'
  | 'استلام من مشروع';

export interface StockMovement {
  MovementID: number;
  DocNo: string;
  DocDate: string;
  DocType: StockDocumentType;
  ItemID: number;
  Quantity: number;
  Unit: string;
  UnitCost: number;
  SourceWarehouseID: number | null;
  TargetWarehouseID: number | null;
  Location: string;
  ProjectID: number | null;
  CostCenter: string;
  ReferenceNo: string;
  Description: string;
  Status: 'مسودة' | 'مرحّل' | 'معكوس';
  CreatedBy: string;
  PostedAt: string;
}
