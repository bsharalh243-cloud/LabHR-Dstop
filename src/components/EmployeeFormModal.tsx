import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  EmployeeCategory,
  EmployeeCompliance,
  EmployeeCore,
  EmployeeFinancial,
  EmployeeStatus,
  EmploymentType,
  Gender,
  HRDatabase,
  MaritalStatus,
  PaymentMethod,
} from '../types/hr';

interface EmployeeFormModalProps {
  open: boolean;
  db: HRDatabase;
  editingEmployeeId: number | null;
  onClose: () => void;
  onSave: (payload: {
    core: Omit<EmployeeCore, 'EmployeeID'> & { EmployeeID?: number };
    financial: Omit<EmployeeFinancial, 'EmployeeID'>;
    compliance: Omit<EmployeeCompliance, 'EmployeeID'>;
  }) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function EmployeeFormModal({
  open,
  db,
  editingEmployeeId,
  onClose,
  onSave,
  onNotify,
}: EmployeeFormModalProps) {
  const [activeTab, setActiveTab] = useState<'core' | 'financial' | 'compliance'>('core');

  // tblEmployees (بدون MotherName/Religion/MilitaryStatus/WorkPermit حسب القرار 2
  // وبدون Phone/PersonalEmail/PlaceOfBirth/BloodType حسب القرار 3)
  const [employeeCode, setEmployeeCode] = useState('');
  const [fingerprintId, setFingerprintId] = useState('');
  const [fullName, setFullName] = useState('');
  const [status, setStatus] = useState<EmployeeStatus>('نشط');
  const [nationalId, setNationalId] = useState('');
  const [idExpiryDate, setIdExpiryDate] = useState('');
  const [nationality, setNationality] = useState('');
  const [gender, setGender] = useState<Gender>('ذكر');
  const [birthDate, setBirthDate] = useState('');
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>('أعزب');
  const [dependentsCount, setDependentsCount] = useState('0');
  const [photo, setPhoto] = useState('');
  const [mobile, setMobile] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [emergencyRelation, setEmergencyRelation] = useState('');
  const [hireDate, setHireDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [probationEndDate, setProbationEndDate] = useState('');
  const [confirmationDate, setConfirmationDate] = useState('');
  const [applicationDate, setApplicationDate] = useState('');
  const [recruitmentSource, setRecruitmentSource] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('دائم');
  const [employeeCategory, setEmployeeCategory] = useState<EmployeeCategory>('مواطن');
  const [departmentId, setDepartmentId] = useState('');
  const [positionId, setPositionId] = useState('');
  const [directManagerId, setDirectManagerId] = useState('');
  const [branch, setBranch] = useState('');
  const [workLocation, setWorkLocation] = useState('');
  const [highestQualification, setHighestQualification] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [skills, setSkills] = useState('');
  const [terminationDate, setTerminationDate] = useState('');
  const [terminationReason, setTerminationReason] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');

  // tblEmployeeFinancial (بدون BankAccount حسب القرار 3)
  const [basicSalary, setBasicSalary] = useState('0');
  const [annualLeaveEntitlement, setAnnualLeaveEntitlement] = useState('30');
  const [bankName, setBankName] = useState('');
  const [iban, setIban] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('تحويل بنكي');
  const [costCenter, setCostCenter] = useState('');
  const [healthInsuranceNo, setHealthInsuranceNo] = useState('');

  // tblEmployeeCompliance
  const [healthInsuranceExpiry, setHealthInsuranceExpiry] = useState('');
  const [profLicenseNo, setProfLicenseNo] = useState('');
  const [profLicenseExpiry, setProfLicenseExpiry] = useState('');
  const [drivingLicenseNo, setDrivingLicenseNo] = useState('');
  const [drivingLicenseExpiry, setDrivingLicenseExpiry] = useState('');

  useEffect(() => {
    if (!open) return;
    setActiveTab('core');
    if (editingEmployeeId !== null) {
      const emp = db.employees.find((e) => e.EmployeeID === editingEmployeeId);
      const fin = db.employeeFinancial.find((f) => f.EmployeeID === editingEmployeeId);
      const comp = db.employeeCompliance.find((c) => c.EmployeeID === editingEmployeeId);
      if (emp) {
        setEmployeeCode(emp.EmployeeCode);
        setFingerprintId(emp.FingerprintID);
        setFullName(emp.FullName);
        setStatus(emp.Status);
        setNationalId(emp.NationalID);
        setIdExpiryDate(emp.IDExpiryDate);
        setNationality(emp.Nationality);
        setGender(emp.Gender);
        setBirthDate(emp.BirthDate);
        setMaritalStatus(emp.MaritalStatus);
        setDependentsCount(String(emp.DependentsCount));
        setPhoto(emp.Photo);
        setMobile(emp.Mobile);
        setWorkEmail(emp.WorkEmail);
        setAddress(emp.Address);
        setEmergencyName(emp.EmergencyContactName);
        setEmergencyPhone(emp.EmergencyContactPhone);
        setEmergencyRelation(emp.EmergencyContactRelation);
        setHireDate(emp.HireDate);
        setProbationEndDate(emp.ProbationEndDate);
        setConfirmationDate(emp.ConfirmationDate);
        setApplicationDate(emp.ApplicationDate);
        setRecruitmentSource(emp.RecruitmentSource);
        setEmploymentType(emp.EmploymentType);
        setEmployeeCategory(emp.EmployeeCategory);
        setDepartmentId(String(emp.DepartmentID));
        setPositionId(String(emp.PositionID));
        setDirectManagerId(emp.DirectManagerID ? String(emp.DirectManagerID) : '');
        setBranch(emp.Branch);
        setWorkLocation(emp.WorkLocation);
        setHighestQualification(emp.HighestQualification);
        setSpecialization(emp.Specialization);
        setSkills(emp.Skills);
        setTerminationDate(emp.TerminationDate);
        setTerminationReason(emp.TerminationReason);
        setIsActive(emp.IsActive);
        setNotes(emp.Notes);
      }
      setBasicSalary(String(fin?.BasicSalary ?? 0));
      setAnnualLeaveEntitlement(String(fin?.AnnualLeaveEntitlement ?? db.settings.DefaultAnnualLeaveDays));
      setBankName(fin?.BankName ?? '');
      setIban(fin?.IBAN ?? '');
      setPaymentMethod(fin?.PaymentMethod ?? 'تحويل بنكي');
      setCostCenter(fin?.CostCenter ?? '');
      setHealthInsuranceNo(fin?.HealthInsuranceNo ?? '');

      setHealthInsuranceExpiry(comp?.HealthInsuranceExpiry ?? '');
      setProfLicenseNo(comp?.ProfessionalLicenseNo ?? '');
      setProfLicenseExpiry(comp?.ProfessionalLicenseExpiry ?? '');
      setDrivingLicenseNo(comp?.DrivingLicenseNo ?? '');
      setDrivingLicenseExpiry(comp?.DrivingLicenseExpiry ?? '');
    } else {
      const nextNum = Math.max(0, ...db.employees.map((e) => e.EmployeeID)) + 1;
      setEmployeeCode(`EMP-${String(nextNum).padStart(4, '0')}`);
      setFingerprintId('');
      setFullName('');
      setStatus('نشط');
      setNationalId('');
      setIdExpiryDate('');
      setNationality('');
      setGender('ذكر');
      setBirthDate('');
      setMaritalStatus('أعزب');
      setDependentsCount('0');
      setPhoto('');
      setMobile('');
      setWorkEmail('');
      setAddress('');
      setEmergencyName('');
      setEmergencyPhone('');
      setEmergencyRelation('');
      setHireDate(new Date().toISOString().slice(0, 10));
      setProbationEndDate('');
      setConfirmationDate('');
      setApplicationDate('');
      setRecruitmentSource('');
      setEmploymentType('دائم');
      setEmployeeCategory('مواطن');
      const firstDept = db.departments[0]?.DepartmentID;
      setDepartmentId(firstDept ? String(firstDept) : '');
      const firstPos = firstDept ? db.positions.find((p) => p.DepartmentID === firstDept) ?? db.positions[0] : db.positions[0];
      setPositionId(firstPos ? String(firstPos.PositionID) : '');
      setDirectManagerId('');
      setBranch('');
      setWorkLocation('');
      setHighestQualification('');
      setSpecialization('');
      setSkills('');
      setTerminationDate('');
      setTerminationReason('');
      setIsActive(true);
      setNotes('');
      setBasicSalary('0');
      setAnnualLeaveEntitlement(String(db.settings.DefaultAnnualLeaveDays));
      setBankName('');
      setIban('');
      setPaymentMethod('تحويل بنكي');
      setCostCenter('');
      setHealthInsuranceNo('');
      setHealthInsuranceExpiry('');
      setProfLicenseNo('');
      setProfLicenseExpiry('');
      setDrivingLicenseNo('');
      setDrivingLicenseExpiry('');
    }
  }, [open, editingEmployeeId, db]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // فقط التحقق من الحقول المطلوبة الأساسية والفهارس الفريدة (لا توجد قواعد التحقق المرفوضة في القرار 4)
    if (!fullName.trim() || !employeeCode.trim()) {
      setActiveTab('core');
      onNotify('error', 'يرجى إدخال الاسم الكامل والرقم الوظيفي.');
      return;
    }
    const duplicateCode = db.employees.some(
      (emp) =>
        emp.EmployeeID !== editingEmployeeId &&
        emp.EmployeeCode.trim().toLowerCase() === employeeCode.trim().toLowerCase()
    );
    if (duplicateCode) {
      setActiveTab('core');
      onNotify('error', `الرقم الوظيفي (${employeeCode}) مكرر — يجب أن يكون فريداً.`);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const existing = editingEmployeeId
      ? db.employees.find((emp) => emp.EmployeeID === editingEmployeeId)
      : undefined;

    onSave({
      core: {
        EmployeeID: editingEmployeeId ?? undefined,
        EmployeeCode: employeeCode.trim(),
        FingerprintID: fingerprintId.trim(),
        FullName: fullName.trim(),
        Status: status,
        NationalID: nationalId.trim(),
        IDExpiryDate: idExpiryDate,
        Nationality: nationality.trim(),
        Gender: gender,
        BirthDate: birthDate,
        MaritalStatus: maritalStatus,
        DependentsCount: Number(dependentsCount) || 0,
        Photo: photo.trim(),
        Mobile: mobile.trim(),
        WorkEmail: workEmail.trim(), // بدون فحص صيغة البريد حسب القرار 4
        Address: address.trim(),
        EmergencyContactName: emergencyName.trim(),
        EmergencyContactPhone: emergencyPhone.trim(),
        EmergencyContactRelation: emergencyRelation.trim(),
        HireDate: hireDate, // بدون فحص HireDate >= BirthDate+18 حسب القرار 4
        ProbationEndDate: probationEndDate,
        ConfirmationDate: confirmationDate,
        ApplicationDate: applicationDate,
        RecruitmentSource: recruitmentSource,
        EmploymentType: employmentType,
        EmployeeCategory: employeeCategory,
        DepartmentID: Number(departmentId) || db.departments[0]?.DepartmentID || 1,
        PositionID: Number(positionId) || db.positions[0]?.PositionID || 1,
        DirectManagerID: directManagerId ? Number(directManagerId) : null,
        Branch: branch.trim(),
        WorkLocation: workLocation.trim(),
        HighestQualification: highestQualification.trim(),
        Specialization: specialization.trim(),
        Skills: skills.trim(),
        TerminationDate: terminationDate,
        TerminationReason: terminationReason.trim(),
        IsActive: isActive,
        CreatedDate: existing?.CreatedDate ?? today,
        ModifiedDate: today,
        Notes: notes.trim(),
      },
      financial: {
        // بدون قاعدة BasicSalary >= 0 حسب القرار 4 (مرونة كاملة)
        BasicSalary: Number(basicSalary) || 0,
        AnnualLeaveEntitlement: Number(annualLeaveEntitlement) || 0,
        BankName: bankName.trim(),
        IBAN: iban.trim(),
        PaymentMethod: paymentMethod,
        CostCenter: costCenter.trim(),
        HealthInsuranceNo: healthInsuranceNo.trim(),
      },
      compliance: {
        HealthInsuranceExpiry: healthInsuranceExpiry,
        ProfessionalLicenseNo: profLicenseNo.trim(),
        ProfessionalLicenseExpiry: profLicenseExpiry,
        DrivingLicenseNo: drivingLicenseNo.trim(),
        DrivingLicenseExpiry: drivingLicenseExpiry,
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={editingEmployeeId ? 'تعديل بيانات الموظف' : 'إضافة موظف جديد'}>
      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {editingEmployeeId ? 'تعديل ملف الموظف' : 'إضافة موظف جديد'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              نموذج مقسّم على 3 جداول بعلاقة 1:1 (القرار 1 = 2) · إدخال مرن بدون قواعد التحقق المرفوضة (القرار 4)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النموذج"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Normalized 1:1 Table Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('core')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'core'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            1. الأساسي والوظيفي (<span className="mono-num text-xs">tblEmployees</span>)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('financial')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'financial'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            2. المالي والتأمين الصحي (<span className="mono-num text-xs">tblEmployeeFinancial</span>)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('compliance')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'compliance'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            3. الامتثال والرخص (<span className="mono-num text-xs">tblEmployeeCompliance</span>)
          </button>
        </div>

        {/* Scrollable Fields Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {activeTab === 'core' && (
            <>
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-500">التعريف الأساسي</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <label className="block text-xs font-medium text-slate-700">
                    الرقم الوظيفي *
                    <input
                      type="text"
                      value={employeeCode}
                      onChange={(e) => setEmployeeCode(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    رقم البصمة
                    <input
                      type="text"
                      value={fingerprintId}
                      onChange={(e) => setFingerprintId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
                    الاسم الكامل *
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="الاسم الرباعي أو الكامل"
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-3">
                <h3 className="text-xs font-semibold text-slate-500">البيانات الشخصية</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <label className="block text-xs font-medium text-slate-700">
                    رقم الهوية
                    <input
                      type="text"
                      value={nationalId}
                      onChange={(e) => setNationalId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    تاريخ انتهاء الهوية
                    <input
                      type="date"
                      value={idExpiryDate}
                      onChange={(e) => setIdExpiryDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    الجنسية
                    <input
                      type="text"
                      value={nationality}
                      onChange={(e) => setNationality(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    الجنس
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as Gender)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="ذكر">ذكر</option>
                      <option value="أنثى">أنثى</option>
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    تاريخ الميلاد
                    <input
                      type="date"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    الحالة الاجتماعية
                    <select
                      value={maritalStatus}
                      onChange={(e) => setMaritalStatus(e.target.value as MaritalStatus)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="أعزب">أعزب</option>
                      <option value="متزوج">متزوج</option>
                      <option value="مطلق">مطلق</option>
                      <option value="أرمل">أرمل</option>
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    عدد المعالين
                    <input
                      type="number"
                      value={dependentsCount}
                      onChange={(e) => setDependentsCount(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    الحالة الوظيفية
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as EmployeeStatus)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="نشط">نشط</option>
                      <option value="تحت التجربة">تحت التجربة</option>
                      <option value="موقوف">موقوف</option>
                      <option value="إجازة بدون راتب">إجازة بدون راتب</option>
                      <option value="منتهي">منتهي</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-3">
                <h3 className="text-xs font-semibold text-slate-500">التواصل والطوارئ</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <label className="block text-xs font-medium text-slate-700">
                    الجوال
                    <input
                      type="text"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    البريد الوظيفي
                    <input
                      type="text"
                      value={workEmail}
                      onChange={(e) => setWorkEmail(e.target.value)}
                      placeholder="name@company.sa"
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md text-left focus:outline-none focus:ring-2 focus:ring-teal-600"
                      dir="ltr"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    العنوان الحالي
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    اسم جهة اتصال الطوارئ
                    <input
                      type="text"
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    هاتف الطوارئ
                    <input
                      type="text"
                      value={emergencyPhone}
                      onChange={(e) => setEmergencyPhone(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    صلة القرابة
                    <input
                      type="text"
                      value={emergencyRelation}
                      onChange={(e) => setEmergencyRelation(e.target.value)}
                      placeholder="أب / زوجة / أخ"
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-3">
                <h3 className="text-xs font-semibold text-slate-500">التوظيف والهيكل التنظيمي</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <label className="block text-xs font-medium text-slate-700">
                    الإدارة
                    <select
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {db.departments.map((d) => (
                        <option key={d.DepartmentID} value={d.DepartmentID}>
                          {d.DepartmentName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    الوظيفة
                    <select
                      value={positionId}
                      onChange={(e) => setPositionId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {db.positions.map((p) => (
                        <option key={p.PositionID} value={p.PositionID}>
                          {p.PositionName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    المدير المباشر
                    <select
                      value={directManagerId}
                      onChange={(e) => setDirectManagerId(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="">بدون</option>
                      {db.employees
                        .filter((emp) => emp.EmployeeID !== editingEmployeeId)
                        .map((emp) => (
                          <option key={emp.EmployeeID} value={emp.EmployeeID}>
                            {emp.FullName}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    تاريخ التعيين
                    <input
                      type="date"
                      value={hireDate}
                      onChange={(e) => setHireDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    نوع التوظيف
                    <select
                      value={employmentType}
                      onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="دائم">دائم</option>
                      <option value="عقد محدد">عقد محدد</option>
                      <option value="تحت التجربة">تحت التجربة</option>
                      <option value="مؤقت">مؤقت</option>
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    فئة الموظف
                    <select
                      value={employeeCategory}
                      onChange={(e) => setEmployeeCategory(e.target.value as EmployeeCategory)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="مواطن">مواطن</option>
                      <option value="وافد">وافد</option>
                      <option value="متعاقد">متعاقد</option>
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    انتهاء فترة التجربة
                    <input
                      type="date"
                      value={probationEndDate}
                      onChange={(e) => setProbationEndDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    تاريخ التثبيت
                    <input
                      type="date"
                      value={confirmationDate}
                      onChange={(e) => setConfirmationDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    الفرع
                    <input
                      type="text"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    موقع العمل
                    <input
                      type="text"
                      value={workLocation}
                      onChange={(e) => setWorkLocation(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    مصدر التوظيف
                    <input
                      type="text"
                      value={recruitmentSource}
                      onChange={(e) => setRecruitmentSource(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    تاريخ التقديم
                    <input
                      type="date"
                      value={applicationDate}
                      onChange={(e) => setApplicationDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-3">
                <h3 className="text-xs font-semibold text-slate-500">التعليم والملاحظات والحوكمة</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <label className="block text-xs font-medium text-slate-700">
                    أعلى مؤهل علمي
                    <input
                      type="text"
                      value={highestQualification}
                      onChange={(e) => setHighestQualification(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    التخصص
                    <input
                      type="text"
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    المهارات
                    <input
                      type="text"
                      value={skills}
                      onChange={(e) => setSkills(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                  <label className="block text-xs font-medium text-slate-700">
                    تاريخ إنهاء الخدمة (عند الخروج فقط)
                    <input
                      type="date"
                      value={terminationDate}
                      onChange={(e) => setTerminationDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    سبب إنهاء الخدمة
                    <input
                      type="text"
                      value={terminationReason}
                      onChange={(e) => setTerminationReason(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-6">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    سجل نشط (IsActive)
                  </label>
                </div>
                <label className="block text-xs font-medium text-slate-700">
                  ملاحظات
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
              </div>
            </>
          )}

          {activeTab === 'financial' && (
            <div className="space-y-5">
              <div className="text-xs text-slate-500">
                الجدول الفرعي بعلاقة 1:1 مع الموظف (<span className="mono-num">tblEmployeeFinancial</span>). تم حذف حقل رقم الحساب البنكي والاكتفاء بالآيبان (القرار 3).
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <label className="block text-xs font-medium text-slate-700">
                  الراتب الأساسي ({db.settings.Currency})
                  <input
                    type="number"
                    step="any"
                    value={basicSalary}
                    onChange={(e) => setBasicSalary(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  استحقاق الإجازة السنوية (يوم)
                  <input
                    type="number"
                    value={annualLeaveEntitlement}
                    onChange={(e) => setAnnualLeaveEntitlement(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  طريقة الدفع
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="تحويل بنكي">تحويل بنكي</option>
                    <option value="شيك">شيك</option>
                    <option value="نقدي">نقدي</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  اسم البنك
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
                  رقم الآيبان (IBAN)
                  <input
                    type="text"
                    value={iban}
                    onChange={(e) => setIban(e.target.value)}
                    placeholder="SA0000000000000000000000"
                    dir="ltr"
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-left focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  مركز التكلفة
                  <input
                    type="text"
                    value={costCenter}
                    onChange={(e) => setCostCenter(e.target.value)}
                    placeholder="CC-OPS-01"
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
                  رقم التأمين الصحي (العلاجي فقط)
                  <input
                    type="text"
                    value={healthInsuranceNo}
                    onChange={(e) => setHealthInsuranceNo(e.target.value)}
                    placeholder="MED-88410"
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'compliance' && (
            <div className="space-y-5">
              <div className="text-xs text-slate-500">
                الجدول الفرعي بعلاقة 1:1 مع الموظف (<span className="mono-num">tblEmployeeCompliance</span>). تم استبعاد رخصة العمل والجواز والإقامة والرقم الضريبي والتأمين الاجتماعي.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <label className="block text-xs font-medium text-slate-700">
                  تاريخ انتهاء التأمين الصحي
                  <input
                    type="date"
                    value={healthInsuranceExpiry}
                    onChange={(e) => setHealthInsuranceExpiry(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  رقم الرخصة المهنية
                  <input
                    type="text"
                    value={profLicenseNo}
                    onChange={(e) => setProfLicenseNo(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  انتهاء الرخصة المهنية
                  <input
                    type="date"
                    value={profLicenseExpiry}
                    onChange={(e) => setProfLicenseExpiry(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  رقم رخصة القيادة
                  <input
                    type="text"
                    value={drivingLicenseNo}
                    onChange={(e) => setDrivingLicenseNo(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md mono-num text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  انتهاء رخصة القيادة
                  <input
                    type="date"
                    value={drivingLicenseExpiry}
                    onChange={(e) => setDrivingLicenseExpiry(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            لا توجد قواعد تحقق مقيدة (القرار 4: رفض الكل)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 bg-white rounded-md hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors"
            >
              {editingEmployeeId ? 'حفظ التعديلات' : 'إضافة الموظف'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
