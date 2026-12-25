import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Boxes,
  Check,
  FileSpreadsheet,
  PackagePlus,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import type {
  InventoryItem,
  PurchaseOrder,
  PurchaseOrderLine,
  StockDocumentType,
  StockMovement,
  Supplier,
  Warehouse,
} from '../types/erp';
import type { HRDatabase } from '../types/hr';
import {
  computeInventorySummary,
  isInboundDocType,
  isOutboundDocType,
  recomputePurchaseOrderTotals,
} from '../utils/erpEngine';
import { matchesDateRange } from '../utils/filterHelpers';
import { AdvancedFilterBar } from './AdvancedFilterBar';

type SupplyTab = 'suppliers' | 'orders' | 'catalog' | 'movements' | 'balances';

interface ProcurementInventoryViewProps {
  db: HRDatabase;
  canCreate?: boolean;
  canApprove?: boolean;
  canDelete?: boolean;
  onAddSupplier: (s: Omit<Supplier, 'SupplierID' | 'SupplierCode'>) => void;
  onDeleteSupplier: (supplierId: number) => void;
  onAddPurchaseOrder: (po: Omit<PurchaseOrder, 'PurchaseID' | 'PurchaseNo'>) => void;
  onApprovePO: (purchaseId: number) => void;
  onReceivePO: (purchaseId: number, warehouseId: number, supplyVoucherNo: string) => boolean;
  onInvoicePO: (purchaseId: number, invoiceRef: string) => void;
  onCancelPO: (purchaseId: number) => void;
  onAddWarehouse: (w: Omit<Warehouse, 'WarehouseID'>) => void;
  onAddItem: (it: Omit<InventoryItem, 'ItemID'>) => void;
  onAddStockMovement: (m: Omit<StockMovement, 'MovementID'>, postImmediately: boolean) => boolean;
  onPostStockMovement: (movementId: number) => void;
  onNotify?: (type: 'success' | 'info' | 'error', text: string) => void;
}

const fmt = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const STOCK_DOC_TYPES: StockDocumentType[] = [
  'استلام مخزني',
  'صرف مخزني',
  'إرجاع للمخزن',
  'تحويل بين مخزنين',
  'تسوية زيادة',
  'تسوية عجز',
  'مرتجع للمورد',
  'صرف لمشروع',
  'استلام من مشروع',
];

export function ProcurementInventoryView({
  db,
  canCreate = true,
  canApprove = true,
  canDelete = true,
  onAddSupplier,
  onDeleteSupplier,
  onAddPurchaseOrder,
  onApprovePO,
  onReceivePO,
  onInvoicePO,
  onCancelPO,
  onAddWarehouse,
  onAddItem,
  onAddStockMovement,
  onPostStockMovement,
  onNotify,
}: ProcurementInventoryViewProps) {
  const [tab, setTab] = useState<SupplyTab>('orders');
  const [showSupForm, setShowSupForm] = useState(false);
  const [showPoForm, setShowPoForm] = useState(false);
  const [showWhForm, setShowWhForm] = useState(false);
  const [showItemForm, setShowItemForm] = useState(false);
  const [showMovForm, setShowMovForm] = useState(false);
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [receiveDocNos, setReceiveDocNos] = useState<Record<number, string>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const suppliers = useMemo(() => db.suppliers ?? [], [db.suppliers]);
  const purchaseOrders = useMemo(() => db.purchaseOrders ?? [], [db.purchaseOrders]);
  const warehouses = useMemo(() => db.warehouses ?? [], [db.warehouses]);
  const items = useMemo(() => db.inventoryItems ?? [], [db.inventoryItems]);
  const movements = useMemo(() => db.stockMovements ?? [], [db.stockMovements]);
  const projects = db.projects ?? [];

  const invSummary = useMemo(
    () => computeInventorySummary(items, warehouses, movements),
    [items, warehouses, movements]
  );

  const visibleOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (!matchesDateRange(po.OrderDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      const sup = suppliers.find((s) => s.SupplierID === po.SupplierID);
      return po.PurchaseNo.toLowerCase().includes(q) || (sup?.SupplierName ?? '').toLowerCase().includes(q) || po.Status.toLowerCase().includes(q);
    });
  }, [purchaseOrders, suppliers, searchQuery, dateFrom, dateTo]);

  const visibleMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movements.filter((m) => {
      if (!matchesDateRange(m.DocDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      const it = items.find((i) => i.ItemID === m.ItemID);
      return m.DocNo.toLowerCase().includes(q) || m.DocType.toLowerCase().includes(q) || (it?.ItemName ?? '').toLowerCase().includes(q) || m.Status.toLowerCase().includes(q);
    });
  }, [movements, items, searchQuery, dateFrom, dateTo]);

  // Receive PO warehouse selector
  const [receiveWhId, setReceiveWhId] = useState('');

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supTax, setSupTax] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supAddress, setSupAddress] = useState('');

  // PO form
  const todayIso = new Date().toISOString().slice(0, 10);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poDate, setPoDate] = useState(todayIso);
  const [poProjectId, setPoProjectId] = useState('');
  const [poDiscount, setPoDiscount] = useState('');
  const [poTaxRate, setPoTaxRate] = useState('');
  const [poNotes, setPoNotes] = useState('');
  const [poLines, setPoLines] = useState<Array<{ itemId: string; qty: string; price: string }>>([]);

  // Warehouse form
  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');
  const [whLoc, setWhLoc] = useState('');
  const [whMgr, setWhMgr] = useState('');

  // Item form
  const [itCode, setItCode] = useState('');
  const [itName, setItName] = useState('');
  const [itCat, setItCat] = useState('');
  const [itUnit, setItUnit] = useState('');
  const [itMin, setItMin] = useState('');
  const [itMax, setItMax] = useState('');
  const [itCost, setItCost] = useState('');

  // Stock Movement form
  const [movDate, setMovDate] = useState(todayIso);
  const [movType, setMovType] = useState<StockDocumentType | ''>('');
  const [movDocNo, setMovDocNo] = useState('');
  const [movItemId, setMovItemId] = useState('');
  const [movQty, setMovQty] = useState('');
  const [movSrcWh, setMovSrcWh] = useState('');
  const [movDstWh, setMovDstWh] = useState('');
  const [movProjectId, setMovProjectId] = useState('');
  const [movRef, setMovRef] = useState('');
  const [movDesc, setMovDesc] = useState('');

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    onAddSupplier({
      SupplierName: supName.trim(),
      Phone: supPhone.trim(),
      Email: supEmail.trim(),
      Address: supAddress.trim(),
      TaxNo: supTax.trim(),
      ContactPerson: supContact.trim(),
      Status: 'نشط',
      Notes: '',
    });
    setSupName('');
    setSupPhone('');
    setSupEmail('');
    setSupTax('');
    setSupContact('');
    setSupAddress('');
    setShowSupForm(false);
  };

  const handleSavePO = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suppliers.some((supplier) => supplier.SupplierID === Number(poSupplierId))) {
      onNotify?.('error', 'يرجى اختيار المورد.');
      return;
    }
    if (poLines.length === 0) {
      onNotify?.('error', 'يجب إضافة صنف واحد على الأقل بكمية موجبة.');
      return;
    }
    const builtLines: PurchaseOrderLine[] = [];
    for (const [idx, line] of poLines.entries()) {
      const item = items.find((candidate) => candidate.ItemID === Number(line.itemId));
      const quantity = Number(line.qty);
      const price = Number(line.price);
      if (
        !item
        || !line.qty.trim()
        || !Number.isFinite(quantity)
        || quantity <= 0
        || !line.price.trim()
        || !Number.isFinite(price)
        || price < 0
      ) {
        onNotify?.('error', `يرجى استكمال الصنف والكمية والسعر في البند رقم ${idx + 1}.`);
        return;
      }
      builtLines.push({
        PurchaseDetailID: Date.now() + idx,
        PurchaseID: 0,
        ItemID: item.ItemID,
        Quantity: quantity,
        ReceivedQty: 0,
        Unit: item.Unit,
        UnitPrice: price,
        LineTotal: Math.round(quantity * price * 100) / 100,
      });
    }
    const totals = recomputePurchaseOrderTotals(builtLines, Number(poDiscount) || 0, Number(poTaxRate) || 0);
    onAddPurchaseOrder({
      OrderDate: poDate,
      SupplierID: Number(poSupplierId),
      ProjectID: poProjectId ? Number(poProjectId) : null,
      CostCenter: 'المشتريات',
      Status: 'مسودة',
      SubTotal: totals.SubTotal,
      DiscountAmount: totals.DiscountAmount,
      TaxRate: Number(poTaxRate) || 0,
      TaxAmount: totals.TaxAmount,
      NetTotal: totals.NetTotal,
      InvoiceRef: '',
      PostedJournalID: null,
      Notes: poNotes.trim(),
      lines: builtLines,
    });
    setPoSupplierId('');
    setPoDiscount('');
    setPoTaxRate('');
    setPoNotes('');
    setPoLines([]);
    setShowPoForm(false);
  };

  const handleSaveWarehouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!whCode.trim() || !whName.trim()) return;
    onAddWarehouse({
      WarehouseCode: whCode.trim(),
      WarehouseName: whName.trim(),
      Location: whLoc.trim(),
      ManagerName: whMgr.trim(),
      Status: 'نشط',
      Notes: '',
    });
    setWhCode('');
    setWhName('');
    setWhLoc('');
    setWhMgr('');
    setShowWhForm(false);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itCode.trim() || !itName.trim() || !itUnit.trim()) {
      onNotify?.('error', 'يرجى إدخال رمز الصنف واسمه ووحدة القياس.');
      return;
    }
    const minQty = Number(itMin);
    const maxQty = Number(itMax);
    const unitCost = Number(itCost);
    if (
      !itMin.trim()
      || !itMax.trim()
      || !itCost.trim()
      || !Number.isFinite(minQty)
      || minQty < 0
      || !Number.isFinite(maxQty)
      || maxQty < 0
      || !Number.isFinite(unitCost)
      || unitCost < 0
    ) {
      onNotify?.('error', 'يرجى إدخال حدود المخزون والتكلفة بقيم رقمية غير سالبة.');
      return;
    }
    onAddItem({
      ItemCode: itCode.trim(),
      ItemName: itName.trim(),
      Category: itCat.trim(),
      Unit: itUnit.trim(),
      MinQty: minQty,
      MaxQty: maxQty,
      UnitCost: unitCost,
      Status: 'نشط',
      Description: '',
      Notes: '',
    });
    setItCode('');
    setItName('');
    setItCat('');
    setItUnit('');
    setItMin('');
    setItMax('');
    setItCost('');
    setShowItemForm(false);
  };

  const handleSaveMovement = (postNow: boolean) => {
    if (!movType) {
      onNotify?.('error', 'يرجى اختيار نوع مستند الحركة.');
      return;
    }
    if (movType === 'استلام مخزني' && !movDocNo.trim()) {
      onNotify?.('error', 'يجب إدخال رقم سند التوريد يدوياً.');
      return;
    }
    const it = items.find((i) => i.ItemID === Number(movItemId));
    const isTransfer = movType === 'تحويل بين مخزنين';
    const isIn = isInboundDocType(movType);
    const isOut = isOutboundDocType(movType);
    const saved = onAddStockMovement(
      {
        DocNo: movDocNo.trim(),
        DocDate: movDate,
        DocType: movType,
        ItemID: Number(movItemId),
        Quantity: Number(movQty) || 0,
        Unit: it?.Unit ?? 'قطعة',
        UnitCost: it?.UnitCost ?? 0,
        SourceWarehouseID: isTransfer || isOut ? Number(movSrcWh) : null,
        TargetWarehouseID: isTransfer || isIn ? Number(movDstWh) : null,
        Location: '',
        ProjectID: movProjectId ? Number(movProjectId) : null,
        CostCenter: 'المخازن',
        ReferenceNo: movRef.trim(),
        Description: movDesc.trim() || `${movType} — ${it?.ItemName ?? ''}`,
        Status: 'مسودة',
        CreatedBy: '',
        PostedAt: '',
      },
      postNow
    );
    if (!saved) return;
    setMovDesc('');
    setMovRef('');
    setMovDocNo('');
    setMovType('');
    setMovItemId('');
    setMovQty('');
    setMovSrcWh('');
    setMovDstWh('');
    setMovProjectId('');
    setShowMovForm(false);
  };

  const exportBalancesExcel = () => {
    const wb = XLSX.utils.book_new();
    const headers = [
      'رقم الصنف',
      'اسم الصنف',
      'التصنيف',
      'الوحدة',
      ...warehouses.map((w) => w.WarehouseName),
      'الرصيد الكلي',
      'الحد الأدنى',
      'قيمة المخزون',
      'حالة التوفر',
    ];
    const data = invSummary.rows.map((r) => [
      r.item.ItemCode,
      r.item.ItemName,
      r.item.Category,
      r.item.Unit,
      ...r.byWarehouse.map((bw) => bw.qty),
      r.totalQty,
      r.item.MinQty,
      r.totalValue,
      r.isOutOfStock ? 'نفد الرصيد' : r.isLowStock ? 'أقل من الحد الأدنى' : 'متوفر',
    ]);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
    ws['!views'] = [{ rightToLeft: true }];
    ws['!cols'] = headers.map(() => ({ wch: 18 }));
    XLSX.utils.book_append_sheet(wb, ws, 'أرصدة_المخزون');
    XLSX.writeFile(wb, `LabHR_Inventory_Balances_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onNotify?.('success', 'تم تصدير كشف أرصدة المخزون بصيغة Excel بنجاح.');
  };

  const visibleBalances = onlyLowStock
    ? invSummary.rows.filter((r) => r.isLowStock || r.isOutOfStock)
    : invSummary.rows;

  const poTotalSpend = purchaseOrders
    .filter((p) => p.Status !== 'ملغي')
    .reduce((s, p) => s + p.NetTotal, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            المشتريات والموردون والمخازن والمستودعات
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            الأقسام 17–18: فصل كامل بين أمر الشراء والاستلام الفعلي والفاتورة وسند الصرف، وحساب أرصدة المخزون من الحركات المرحّلة فقط.
          </p>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
            <div className="text-xs text-slate-500 font-medium">إجمالي قيمة المخزون</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
              {fmt(invSummary.totalValue)} <span className="text-xs font-normal text-slate-500">{db.settings.Currency}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{items.length} أصناف · {warehouses.length} مستودعات</div>
          </div>
          <div className="bg-amber-50/70 border border-amber-200 rounded-lg px-4 py-3">
            <div className="text-xs text-amber-800 font-medium">تنبيهات إعادة الطلب</div>
            <div className="text-xl font-bold text-amber-900 tabular-nums mt-1">
              {invSummary.lowStockCount + invSummary.outOfStockCount}
            </div>
            <div className="text-[11px] text-amber-700 mt-0.5">
              {invSummary.lowStockCount} تحت الحد الأدنى · {invSummary.outOfStockCount} نافد
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
            <div className="text-xs text-slate-500 font-medium">إجمالي أوامر الشراء</div>
            <div className="text-xl font-bold text-teal-800 tabular-nums mt-1">
              {fmt(poTotalSpend)} <span className="text-xs font-normal text-slate-500">{db.settings.Currency}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{purchaseOrders.length} أمر شراء · {suppliers.length} موردين</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
            <div className="text-xs text-slate-500 font-medium">حركات المخزون المسجلة</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{movements.length}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {movements.filter((m) => m.Status === 'مرحّل').length} مرحّل · {movements.filter((m) => m.Status === 'مسودة').length} مسودة
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md overflow-x-auto">
          {(
            [
              { id: 'orders', label: `أوامر وفواتير الشراء (${purchaseOrders.length})`, icon: ShoppingCart },
              { id: 'suppliers', label: `الموردون (${suppliers.length})`, icon: Truck },
              { id: 'catalog', label: `المستودعات والأصناف (${items.length})`, icon: WarehouseIcon },
              { id: 'movements', label: `حركات المخزون (${movements.length})`, icon: PackagePlus },
              { id: 'balances', label: 'كشف الأرصدة وإعادة الطلب', icon: Boxes },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap ${
                  tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Purchase Orders */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>مستودع الاستلام الافتراضي:</span>
              <select value={receiveWhId} onChange={(e) => setReceiveWhId(e.target.value)} className="px-2.5 py-1.5 border border-slate-300 rounded bg-white">
                <option value="">اختر مستودعاً</option>
                {warehouses.map((w) => (
                  <option key={w.WarehouseID} value={w.WarehouseID}>{w.WarehouseName}</option>
                ))}
              </select>
            </div>
            {canCreate && (
              <button type="button" onClick={() => setShowPoForm((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white rounded-md">
                <Plus className="w-4 h-4" /> أمر شراء جديد
              </button>
            )}
          </div>

          {showPoForm && (
            <form onSubmit={handleSavePO} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <label className="text-xs font-medium text-slate-700 lg:col-span-2">
                  المورد
                  <select value={poSupplierId} onChange={(e) => setPoSupplierId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="">اختر المورد</option>
                    {suppliers.map((s) => (
                      <option key={s.SupplierID} value={s.SupplierID}>{s.SupplierName}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  التاريخ
                  <input type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الخصم
                  <input required type="number" step="0.01" min="0" value={poDiscount} onChange={(e) => setPoDiscount(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الضريبة %
                  <input required type="number" step="0.5" min="0" value={poTaxRate} onChange={(e) => setPoTaxRate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" />
                </label>
              </div>
              <div className="space-y-2">
                {poLines.map((ln, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <label className="sm:col-span-6 text-xs text-slate-600">
                      الصنف
                      <select
                        required
                        value={ln.itemId}
                        onChange={(e) => {
                          const it = items.find((x) => x.ItemID === Number(e.target.value));
                          setPoLines((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, itemId: e.target.value, price: it ? String(it.UnitCost) : '' } : x))
                          );
                        }}
                        className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded bg-white"
                      >
                        <option value="">اختر الصنف</option>
                        {items.map((it) => (
                          <option key={it.ItemID} value={it.ItemID}>{it.ItemCode} — {it.ItemName} ({it.Unit})</option>
                        ))}
                      </select>
                    </label>
                    <label className="sm:col-span-2 text-xs text-slate-600">
                      الكمية
                      <input required type="number" min="1" value={ln.qty} onChange={(e) => setPoLines((prev) => prev.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))} className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded mono-num" />
                    </label>
                    <label className="sm:col-span-3 text-xs text-slate-600">
                      سعر الوحدة
                      <input required type="number" step="0.01" min="0" value={ln.price} onChange={(e) => setPoLines((prev) => prev.map((x, i) => (i === idx ? { ...x, price: e.target.value } : x)))} className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded mono-num" />
                    </label>
                    <div className="sm:col-span-1">
                      <button type="button" aria-label="حذف بند الصنف" onClick={() => setPoLines((prev) => prev.filter((_, i) => i !== idx))} className="p-2 text-slate-400 hover:text-red-700">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <button type="button" onClick={() => setPoLines((prev) => [...prev, { itemId: '', qty: '', price: '' }])} className="text-xs font-semibold text-teal-700 hover:underline">
                  + إضافة بند صنف
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-medium text-slate-700">
                  المشروع
                  <select value={poProjectId} onChange={(e) => setPoProjectId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="">عام</option>
                    {projects.map((p) => (
                      <option key={p.ProjectID} value={p.ProjectID}>{p.ProjectName}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  ملاحظات
                  <input value={poNotes} onChange={(e) => setPoNotes(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowPoForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">إلغاء</button>
                <button type="submit" className="px-4 py-2 text-xs font-bold bg-teal-700 text-white rounded-md">حفظ أمر الشراء (مسودة)</button>
              </div>
            </form>
          )}

          <AdvancedFilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="بحث برقم أمر الشراء، المورد أو الحالة..."
            dateFrom={dateFrom}
            onDateFromChange={setDateFrom}
            dateTo={dateTo}
            onDateToChange={setDateTo}
            resultCount={visibleOrders.length}
            totalCount={purchaseOrders.length}
            onClear={() => {
              setSearchQuery('');
              setDateFrom('');
              setDateTo('');
            }}
          />

          <div className="space-y-3">
            {visibleOrders.map((po) => {
              const sup = suppliers.find((s) => s.SupplierID === po.SupplierID);
              return (
                <div key={po.PurchaseID} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span dir="ltr" className="mono-num text-xs font-bold text-slate-900">{po.PurchaseNo}</span>
                      <span dir="ltr" className="mono-num text-xs text-slate-500">{po.OrderDate}</span>
                      <span className="text-xs font-semibold text-slate-800">{sup?.SupplierName ?? '—'}</span>
                      <span className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                        po.Status === 'مفوتر'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : po.Status === 'مستلم بالكامل'
                            ? 'bg-teal-50 text-teal-800 border-teal-200'
                            : po.Status === 'معتمد'
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : po.Status === 'ملغي'
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}>
                        {po.Status}
                      </span>
                      <span className="mono-num text-xs font-bold text-slate-900">{fmt(po.NetTotal)} {db.settings.Currency}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {canApprove && po.Status === 'مسودة' && (
                        <>
                          <button type="button" onClick={() => onApprovePO(po.PurchaseID)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-indigo-700 text-white rounded hover:bg-indigo-800">
                            <Check className="w-3 h-3" /> اعتماد الأمر
                          </button>
                          <button type="button" onClick={() => onCancelPO(po.PurchaseID)} className="px-2 py-1 text-xs border border-slate-300 text-red-700 rounded hover:bg-red-50">
                            إلغاء
                          </button>
                        </>
                      )}
                      {canApprove && po.Status === 'معتمد' && (
                        <div className="flex items-center gap-1.5">
                          <input
                            required
                            aria-label={`رقم سند التوريد لأمر ${po.PurchaseNo}`}
                            value={receiveDocNos[po.PurchaseID] ?? ''}
                            onChange={(event) => setReceiveDocNos((prev) => ({ ...prev, [po.PurchaseID]: event.target.value }))}
                            placeholder="رقم سند التوريد اليدوي"
                            className="w-40 px-2 py-1.5 text-xs border border-slate-300 rounded"
                          />
                          <button
                            type="button"
                            disabled={!receiveWhId || !(receiveDocNos[po.PurchaseID] ?? '').trim()}
                            onClick={() => {
                              const supplyVoucherNo = receiveDocNos[po.PurchaseID] ?? '';
                              if (onReceivePO(po.PurchaseID, Number(receiveWhId), supplyVoucherNo)) {
                                setReceiveDocNos((prev) => ({ ...prev, [po.PurchaseID]: '' }));
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-teal-700 text-white rounded hover:bg-teal-800 disabled:opacity-50"
                          >
                            <PackagePlus className="w-3 h-3" /> استلام مخزني فعلي
                          </button>
                        </div>
                      )}
                      {canApprove && po.Status === 'مستلم بالكامل' && (
                        <button type="button" onClick={() => onInvoicePO(po.PurchaseID, `INV-${po.PurchaseID}${new Date().getFullYear()}`)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-emerald-700 text-white rounded hover:bg-emerald-800">
                          إصدار فاتورة وقيد استحقاق
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-xs text-right">
                      <tbody className="divide-y divide-slate-100">
                        {po.lines.map((ln) => {
                          const it = items.find((i) => i.ItemID === ln.ItemID);
                          return (
                            <tr key={ln.PurchaseDetailID}>
                              <td className="py-2 px-4 font-medium text-slate-800">{it?.ItemCode} — {it?.ItemName}</td>
                              <td className="py-2 px-4 text-center mono-num">المطلوب: {ln.Quantity} {ln.Unit}</td>
                              <td className="py-2 px-4 text-center mono-num text-teal-700">المستلم: {ln.ReceivedQty}</td>
                              <td className="py-2 px-4 text-left mono-num">{fmt(ln.UnitPrice)}</td>
                              <td className="py-2 px-4 text-left mono-num font-semibold">{fmt(ln.LineTotal)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Suppliers */}
      {tab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            {canCreate && (
              <button type="button" onClick={() => setShowSupForm((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white rounded-md">
                <Plus className="w-4 h-4" /> مورد جديد
              </button>
            )}
          </div>
          {showSupForm && (
            <form onSubmit={handleSaveSupplier} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <label className="text-xs font-medium text-slate-700">اسم المورد<input required value={supName} onChange={(e) => setSupName(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" /></label>
                <label className="text-xs font-medium text-slate-700">مسؤول التواصل<input value={supContact} onChange={(e) => setSupContact(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" /></label>
                <label className="text-xs font-medium text-slate-700">الهاتف<input value={supPhone} onChange={(e) => setSupPhone(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" /></label>
                <label className="text-xs font-medium text-slate-700">البريد الإلكتروني<input value={supEmail} onChange={(e) => setSupEmail(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" /></label>
                <label className="text-xs font-medium text-slate-700">الرقم الضريبي<input value={supTax} onChange={(e) => setSupTax(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" /></label>
                <label className="text-xs font-medium text-slate-700">العنوان<input value={supAddress} onChange={(e) => setSupAddress(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" /></label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowSupForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">إلغاء</button>
                <button type="submit" className="px-4 py-2 text-xs font-bold bg-teal-700 text-white rounded-md">حفظ المورد</button>
              </div>
            </form>
          )}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">الرمز</th>
                    <th className="py-3 px-4">اسم المورد</th>
                    <th className="py-3 px-4">جهة التواصل</th>
                    <th className="py-3 px-4">الهاتف</th>
                    <th className="py-3 px-4">الرقم الضريبي</th>
                    <th className="py-3 px-4">العنوان</th>
                    {canDelete && <th className="py-3 px-3"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {suppliers.map((s) => (
                    <tr key={s.SupplierID} className="hover:bg-slate-50">
                      <td className="py-3 px-4 mono-num text-xs font-bold text-slate-700">{s.SupplierCode}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{s.SupplierName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{s.ContactPerson || '—'}</td>
                      <td className="py-3 px-4 mono-num text-xs text-slate-600">{s.Phone || '—'}</td>
                      <td className="py-3 px-4 mono-num text-xs text-slate-600">{s.TaxNo || '—'}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{s.Address || '—'}</td>
                      {canDelete && (
                        <td className="py-3 px-3">
                          <button type="button" onClick={() => onDeleteSupplier(s.SupplierID)} className="p-1 text-slate-400 hover:text-red-700 rounded" aria-label={`حذف ${s.SupplierName}`}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Warehouses & Inventory Items */}
      {tab === 'catalog' && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">المستودعات والمخازن ({warehouses.length})</h3>
              {canCreate && (
                <button type="button" onClick={() => setShowWhForm((v) => !v)} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold border border-teal-700 text-teal-800 rounded-md hover:bg-teal-50">
                  <Plus className="w-3.5 h-3.5" /> مستودع جديد
                </button>
              )}
            </div>
            {showWhForm && (
              <form onSubmit={handleSaveWarehouse} className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <label className="text-xs font-medium text-slate-700">الرمز<input required value={whCode} onChange={(e) => setWhCode(e.target.value)} placeholder="WH-DMM" className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded mono-num" /></label>
                <label className="text-xs font-medium text-slate-700">اسم المستودع<input required value={whName} onChange={(e) => setWhName(e.target.value)} className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded" /></label>
                <label className="text-xs font-medium text-slate-700">الموقع<input value={whLoc} onChange={(e) => setWhLoc(e.target.value)} className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded" /></label>
                <div className="flex gap-2">
                  <input value={whMgr} onChange={(e) => setWhMgr(e.target.value)} placeholder="أمين المستودع" className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded" />
                  <button type="submit" className="px-3 py-2 text-xs font-bold bg-teal-700 text-white rounded">حفظ</button>
                </div>
              </form>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {warehouses.map((w) => (
                <div key={w.WarehouseID} className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900">{w.WarehouseName}</span>
                    <span className="mono-num text-[11px] font-semibold text-teal-800">{w.WarehouseCode}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">{w.Location || '—'}</div>
                  <div className="text-xs text-slate-600 mt-2">الأمين: <strong>{w.ManagerName || '—'}</strong></div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">دليل الأصناف والمواد ({items.length})</h3>
              {canCreate && (
                <button type="button" onClick={() => setShowItemForm((v) => !v)} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-teal-700 text-white rounded-md hover:bg-teal-800">
                  <Plus className="w-3.5 h-3.5" /> صنف جديد
                </button>
              )}
            </div>
            {showItemForm && (
              <form onSubmit={handleSaveItem} className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-8 gap-3 items-end">
                <label className="text-xs font-medium text-slate-700">الرمز<input required value={itCode} onChange={(e) => setItCode(e.target.value)} className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded mono-num" /></label>
                <label className="text-xs font-medium text-slate-700 lg:col-span-2">اسم الصنف<input required value={itName} onChange={(e) => setItName(e.target.value)} className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded" /></label>
                <label className="text-xs font-medium text-slate-700">التصنيف<input value={itCat} onChange={(e) => setItCat(e.target.value)} className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded" /></label>
                <label className="text-xs font-medium text-slate-700">الوحدة<input required value={itUnit} onChange={(e) => setItUnit(e.target.value)} className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded" /></label>
                <label className="text-xs font-medium text-slate-700">الحد الأدنى<input required type="number" min="0" value={itMin} onChange={(e) => setItMin(e.target.value)} className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded mono-num" /></label>
                <label className="text-xs font-medium text-slate-700">الحد الأعلى<input required type="number" min="0" value={itMax} onChange={(e) => setItMax(e.target.value)} className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded mono-num" /></label>
                <div className="flex gap-1.5">
                  <input required type="number" min="0" step="0.01" value={itCost} onChange={(e) => setItCost(e.target.value)} placeholder="التكلفة" aria-label="تكلفة الوحدة" className="flex-1 min-w-0 px-2 py-2 text-xs border border-slate-300 rounded mono-num" />
                  <button type="submit" className="px-3 py-2 text-xs font-bold bg-teal-700 text-white rounded">حفظ</button>
                </div>
              </form>
            )}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4">الرمز</th>
                      <th className="py-3 px-4">اسم الصنف</th>
                      <th className="py-3 px-4">التصنيف</th>
                      <th className="py-3 px-4 text-center">الوحدة</th>
                      <th className="py-3 px-4 text-center">الحد الأدنى / الأعلى</th>
                      <th className="py-3 px-4 text-left">التكلفة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((it) => (
                      <tr key={it.ItemID} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 mono-num text-xs font-bold text-slate-700">{it.ItemCode}</td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{it.ItemName}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-600">{it.Category}</td>
                        <td className="py-2.5 px-4 text-center text-xs">{it.Unit}</td>
                        <td className="py-2.5 px-4 text-center mono-num text-xs">{it.MinQty} / {it.MaxQty}</td>
                        <td className="py-2.5 px-4 text-left mono-num text-xs font-semibold">{fmt(it.UnitCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Stock Movements */}
      {tab === 'movements' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs text-slate-600">
              يمنع النظام الكميات الصفرية/السالبة والصرف عند عدم كفاية الرصيد في المستودع المصدر.
            </div>
            {canCreate && (
              <button type="button" onClick={() => setShowMovForm((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white rounded-md">
                <Plus className="w-4 h-4" /> مستند حركة مخزنية
              </button>
            )}
          </div>
          {showMovForm && (
            <div className="bg-white border border-teal-200 rounded-lg p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="text-xs font-medium text-slate-700">
                  نوع المستند
                  <select value={movType} onChange={(e) => setMovType(e.target.value as StockDocumentType | '')} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="">اختر نوع المستند</option>
                    {STOCK_DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>{dt}</option>
                    ))}
                  </select>
                </label>
                {movType === 'استلام مخزني' && (
                  <label className="text-xs font-medium text-slate-700">
                    رقم سند التوريد (يدوي)
                    <input required value={movDocNo} onChange={(e) => setMovDocNo(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" />
                  </label>
                )}
                <label className="text-xs font-medium text-slate-700">
                  التاريخ
                  <input type="date" value={movDate} onChange={(e) => setMovDate(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الصنف
                  <select value={movItemId} onChange={(e) => setMovItemId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="">اختر صنفاً</option>
                    {items.map((it) => (
                      <option key={it.ItemID} value={it.ItemID}>{it.ItemCode} — {it.ItemName}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  الكمية
                  <input required type="number" step="0.5" min="0.5" value={movQty} onChange={(e) => setMovQty(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num" />
                </label>
                {(movType === 'تحويل بين مخزنين' || (movType !== '' && isOutboundDocType(movType))) && (
                  <label className="text-xs font-medium text-slate-700">
                    المخزن المصدر
                    <select value={movSrcWh} onChange={(e) => setMovSrcWh(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                      <option value="">اختر مخزناً</option>
                      {warehouses.map((w) => (
                        <option key={w.WarehouseID} value={w.WarehouseID}>{w.WarehouseName}</option>
                      ))}
                    </select>
                  </label>
                )}
                {(movType === 'تحويل بين مخزنين' || (movType !== '' && isInboundDocType(movType))) && (
                  <label className="text-xs font-medium text-slate-700">
                    المخزن المستلم
                    <select value={movDstWh} onChange={(e) => setMovDstWh(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                      <option value="">اختر مستودعاً</option>
                      {warehouses.map((w) => (
                        <option key={w.WarehouseID} value={w.WarehouseID}>{w.WarehouseName}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="text-xs font-medium text-slate-700">
                  المشروع
                  <select value={movProjectId} onChange={(e) => setMovProjectId(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                    <option value="">عام</option>
                    {projects.map((p) => (
                      <option key={p.ProjectID} value={p.ProjectID}>{p.ProjectName}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700">
                  المرجع / البيان
                  <input value={movDesc} onChange={(e) => setMovDesc(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowMovForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md">إلغاء</button>
                <button type="button" onClick={() => handleSaveMovement(false)} className="px-3.5 py-2 text-xs font-semibold border border-teal-700 text-teal-800 rounded-md">حفظ مسودة</button>
                {canApprove && (
                  <button type="button" onClick={() => handleSaveMovement(true)} className="px-4 py-2 text-xs font-bold bg-teal-700 text-white rounded-md">حفظ وترحيل</button>
                )}
              </div>
            </div>
          )}

          <AdvancedFilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="بحث برقم المستند، النوع، الصنف أو الحالة..."
            dateFrom={dateFrom}
            onDateFromChange={setDateFrom}
            dateTo={dateTo}
            onDateToChange={setDateTo}
            resultCount={visibleMovements.length}
            totalCount={movements.length}
            onClear={() => {
              setSearchQuery('');
              setDateFrom('');
              setDateTo('');
            }}
          />

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">المستند</th>
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">النوع</th>
                    <th className="py-3 px-4">الصنف</th>
                    <th className="py-3 px-4 text-center">الكمية</th>
                    <th className="py-3 px-4">المخزن (من / إلى)</th>
                    <th className="py-3 px-4 text-center">الحالة</th>
                    <th className="py-3 px-4">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleMovements.map((m) => {
                    const it = items.find((i) => i.ItemID === m.ItemID);
                    const src = warehouses.find((w) => w.WarehouseID === m.SourceWarehouseID)?.WarehouseName;
                    const dst = warehouses.find((w) => w.WarehouseID === m.TargetWarehouseID)?.WarehouseName;
                    return (
                      <tr key={m.MovementID} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span dir="ltr" className="mono-num text-xs font-bold text-slate-800">{m.DocNo}</span>
                        </td>
                        <td className="py-2.5 px-4 mono-num text-xs text-slate-600 whitespace-nowrap">{m.DocDate}</td>
                        <td className="py-2.5 px-4 text-xs font-semibold text-indigo-800 whitespace-nowrap">{m.DocType}</td>
                        <td className="py-2.5 px-4 text-xs font-medium text-slate-900">{it?.ItemName ?? `#${m.ItemID}`}</td>
                        <td className="py-2.5 px-4 text-center text-xs font-bold whitespace-nowrap">
                          <span dir="ltr" className="mono-num">{m.Quantity}</span> <span className="font-normal text-slate-600">{m.Unit}</span>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600">
                          {src && dst ? `${src} ← ${dst}` : dst ? `إلى: ${dst}` : src ? `من: ${src}` : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <span className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                            m.Status === 'مرحّل' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {m.Status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          {canApprove && m.Status === 'مسودة' && (
                            <button type="button" onClick={() => onPostStockMovement(m.MovementID)} className="px-2.5 py-1 text-xs font-bold bg-emerald-700 text-white rounded hover:bg-emerald-800">
                              ترحيل
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Live Stock Balances Matrix */}
      {tab === 'balances' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input type="checkbox" checked={onlyLowStock} onChange={(e) => setOnlyLowStock(e.target.checked)} className="accent-amber-600 w-4 h-4" />
              إظهار الأصناف التي بلغت حد إعادة الطلب فقط ({invSummary.lowStockCount + invSummary.outOfStockCount})
            </label>
            <button type="button" onClick={exportBalancesExcel} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white rounded-md">
              <FileSpreadsheet className="w-4 h-4" /> تصدير الأرصدة Excel
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-sm text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">الصنف</th>
                    {warehouses.map((w) => (
                      <th key={w.WarehouseID} className="py-3 px-3 text-center text-[11px]">{w.WarehouseName}</th>
                    ))}
                    <th className="py-3 px-4 text-center">الإجمالي</th>
                    <th className="py-3 px-4 text-center">الحد الأدنى</th>
                    <th className="py-3 px-4 text-left">القيمة</th>
                    <th className="py-3 px-4 text-center">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleBalances.map((r) => (
                    <tr key={r.item.ItemID} className={r.isLowStock ? 'bg-amber-50/40' : 'hover:bg-slate-50'}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.item.ItemName}</div>
                        <div className="mono-num text-[11px] text-slate-500">{r.item.ItemCode} · {r.item.Unit}</div>
                      </td>
                      {r.byWarehouse.map((bw) => (
                        <td key={bw.warehouseId} className="py-3 px-3 text-center mono-num text-xs font-medium text-slate-700">
                          {bw.qty}
                        </td>
                      ))}
                      <td className="py-3 px-4 text-center mono-num font-bold text-slate-900">{r.totalQty}</td>
                      <td className="py-3 px-4 text-center mono-num text-xs text-slate-500">{r.item.MinQty}</td>
                      <td className="py-3 px-4 text-left mono-num text-xs font-semibold text-slate-800">{fmt(r.totalValue)}</td>
                      <td className="py-3 px-4 text-center">
                        {r.isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-red-50 text-red-700 border border-red-200 rounded">
                            <AlertTriangle className="w-3 h-3" /> نافد
                          </span>
                        ) : r.isLowStock ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded">
                            <AlertTriangle className="w-3 h-3" /> إعادة طلب
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                            متوفر
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
