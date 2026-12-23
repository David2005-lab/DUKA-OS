/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  Plus, 
  Trash2, 
  FileCheck, 
  Star, 
  NotebookPen, 
  Contact, 
  CheckSquare, 
  TrendingDown, 
  FileText, 
  Clock, 
  UsersRound, 
  Briefcase,
  KeyRound,
  Lock
} from 'lucide-react';
import { Supplier, PurchaseOrder, Employee, Product, Branch, UserRole } from '../types';
import { db } from '../db';
import { translations } from '../translations';
import TableColumnToggle, { TableColumnDef, useColumnVisibility } from './TableColumnToggle';
import {
  ASSIGNABLE_STAFF_ROLES,
  OPEN_STAFF_EVENT,
  OPEN_SUPPLIERS_SUBTAB_KEY,
  dispatchStaffDirectoryUpdated,
  getRosterOnlyCashiers,
  importLegacyRosterToEmployees,
  syncCashierRosterEntry
} from '../utils/staffDirectory';

interface SupplierStaffProps {
  language: 'EN' | 'SW';
  currentBranch: string;
  userEmail: string;
}

export default function SupplierStaff({ language, currentBranch, userEmail }: SupplierStaffProps) {
  const t = translations[language];
  const isSw = language === 'SW';

  // Tab configurations (auto-open Staff & Roles when linked from Sidebar/POS/Shift Modal)
  const [procurementSubTab, setProcurementSubTab] = useState<'procure' | 'employees'>(() => {
    try {
      if (localStorage.getItem(OPEN_SUPPLIERS_SUBTAB_KEY) === 'employees') {
        localStorage.removeItem(OPEN_SUPPLIERS_SUBTAB_KEY);
        return 'employees';
      }
    } catch {
      // ignore
    }
    return 'procure';
  });

  // States
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);

  // Creators overlays
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [showReplenishForm, setShowReplenishForm] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [confirmDeleteSupplierId, setConfirmDeleteSupplierId] = useState<string | null>(null);

  const poItemCols: TableColumnDef[] = [
    { id: 'product', label: isSw ? 'Jina la Bidhaa' : 'Product Name', pinned: true },
    { id: 'qty', label: isSw ? 'Idadi' : 'Batch Qty', defaultVisibleMobile: true },
    { id: 'cost', label: isSw ? 'Gharama ya Ununuzi' : 'Negotiated Cost', defaultVisibleMobile: false },
    { id: 'total', label: isSw ? 'Jumla ya Mstari' : 'Row Total', defaultVisibleMobile: true }
  ];
  const staffCols: TableColumnDef[] = [
    { id: 'employee', label: isSw ? 'Mfanyakazi' : 'Employee', pinned: true },
    { id: 'role', label: isSw ? 'Wadhifa / Cheo' : 'Assigned Role', defaultVisibleMobile: true },
    { id: 'salary', label: isSw ? 'Mshahara' : 'Base Salary', defaultVisibleMobile: false },
    { id: 'attendance', label: isSw ? 'Mahudhurio' : 'Attendance', defaultVisibleMobile: true }
  ];
  const poColCtrl = useColumnVisibility('supplier_po_items', poItemCols);
  const staffColCtrl = useColumnVisibility('staff_attendance', staffCols);

  // Forms states : Supplier
  const [supName, setSupName] = useState('');
  const [supComp, setSupComp] = useState('');
  const [supTin, setSupTin] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddr, setSupAddr] = useState('');
  const [supRating, setSupRating] = useState(5);

  // Forms states : Employee
  const [empName, setEmpName] = useState('');
  const [empRole, setEmpRole] = useState<'Owner' | 'Manager' | 'Accountant' | 'Cashier' | 'Salesperson' | 'Storekeeper'>('Storekeeper');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empSalary, setEmpSalary] = useState(0);
  const [empPin, setEmpPin] = useState('');
  const [editingPinEmpId, setEditingPinEmpId] = useState<string | null>(null);
  const [editPinValue, setEditPinValue] = useState('');
  const [empRoleFilter, setEmpRoleFilter] = useState<'All' | UserRole>('All');
  const [confirmDeleteEmpId, setConfirmDeleteEmpId] = useState<string | null>(null);
  const [empFormError, setEmpFormError] = useState<string | null>(null);
  const [legacyRosterCount, setLegacyRosterCount] = useState<number>(() => getRosterOnlyCashiers().length);

  // Forms states : Replenish Purchase Order
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [replenishItems, setReplenishItems] = useState<{ productId: string; qty: number; cost: number }[]>([]);

  const loadAllData = () => {
    setSuppliers(db.getSuppliers());
    setPurchases(db.getPurchases());
    setEmployees(db.getEmployees());
    setProducts(db.getProducts());
    setBranches(db.getBranches());
    setLegacyRosterCount(getRosterOnlyCashiers().length);
  };

  useEffect(() => {
    loadAllData();
    const handleLiveUpdate = () => loadAllData();
    const handleOpenStaff = () => {
      try {
        localStorage.removeItem(OPEN_SUPPLIERS_SUBTAB_KEY);
      } catch {
        // ignore
      }
      setProcurementSubTab('employees');
      loadAllData();
    };
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    window.addEventListener(OPEN_STAFF_EVENT, handleOpenStaff);
    return () => {
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
      window.removeEventListener(OPEN_STAFF_EVENT, handleOpenStaff);
    };
  }, [currentBranch]);

  // Handle supplier save
  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName || !supPhone) return;

    db.addSupplier({
      id: `sup-${Date.now()}`,
      name: supName,
      companyName: supComp,
      tin: supTin,
      phone: supPhone,
      email: supEmail,
      address: supAddr,
      rating: supRating
    }, userEmail);

    setSupName('');
    setSupComp('');
    setSupTin('');
    setSupPhone('');
    setSupEmail('');
    setSupAddr('');
    setSupRating(5);
    setShowAddSupplier(false);
    loadAllData();
  };

  // Handle employee save
  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    setEmpFormError(null);
    if (!empName.trim() || !empPhone.trim()) {
      setEmpFormError(
        isSw
          ? 'Tafadhali jaza jina kamili na namba ya simu ya mfanyakazi.'
          : 'Please enter the employee full name and phone number.'
      );
      return;
    }
    const cleanPin = empPin.trim().replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      setEmpFormError(
        isSw
          ? 'Tafadhali weka PIN ya siri ya tarakimu 4 kwa mfanyakazi huyu (mf. 2580).'
          : 'Please set a 4-digit security PIN for this employee (e.g. 2580).'
      );
      return;
    }

    const newEmployee: Employee = {
      id: `emp-${Date.now()}`,
      name: empName.trim(),
      role: empRole,
      email: empEmail.trim() || `${empName.trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'staff'}@enterprise-erp.com`,
      phone: empPhone.trim(),
      salary: empSalary,
      pin: cleanPin,
      active: true,
      attendance: {},
      leaveRequests: [],
      photoUrl: ''
    };
    db.addEmployee(newEmployee, userEmail);
    syncCashierRosterEntry({
      name: newEmployee.name,
      role: newEmployee.role,
      shift: 'Morning Shift',
      pin: cleanPin
    });
    dispatchStaffDirectoryUpdated();

    setEmpName('');
    setEmpRole('Cashier');
    setEmpEmail('');
    setEmpPhone('');
    setEmpSalary(0);
    setEmpPin('');
    setEmpFormError(null);
    setShowAddEmployee(false);
    loadAllData();
    setStatusNotice(
      isSw
        ? `Mfanyakazi ${newEmployee.name} (${newEmployee.role}) amesajiliwa na sasa anaonekana kwenye POS, Shift Modal na Vyeo.`
        : `Staff member ${newEmployee.name} (${newEmployee.role}) registered and synced to POS, Shift Modal & Roles.`
    );
    setTimeout(() => setStatusNotice(null), 4500);
  };

  const handleUpdateEmployeeRole = (emp: Employee, nextRole: UserRole) => {
    const updated: Employee = { ...emp, role: nextRole };
    db.updateEmployee(updated, userEmail);
    syncCashierRosterEntry({
      name: emp.name,
      role: nextRole,
      pin: emp.pin
    });
    dispatchStaffDirectoryUpdated();
    loadAllData();
    setStatusNotice(
      isSw
        ? `Cheo cha ${emp.name} kimebadilishwa kuwa ${nextRole}.`
        : `Updated role for ${emp.name} to ${nextRole}.`
    );
    setTimeout(() => setStatusNotice(null), 3500);
  };

  const handleDeleteEmployee = (emp: Employee) => {
    syncCashierRosterEntry({
      name: emp.name,
      role: emp.role,
      remove: true
    });
    db.deleteEmployee(emp.id, userEmail);
    dispatchStaffDirectoryUpdated();
    setConfirmDeleteEmpId(null);
    loadAllData();
    setStatusNotice(
      isSw ? `Mfanyakazi ${emp.name} ameondolewa.` : `Removed staff profile ${emp.name}.`
    );
    setTimeout(() => setStatusNotice(null), 3500);
  };

  const handleUpdateEmployeePin = (emp: Employee) => {
    const cleanPin = editPinValue.trim().replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      setEmpFormError(
        isSw ? 'PIN lazima iwe tarakimu 4 za namba pekee.' : 'PIN must be exactly 4 numeric digits.'
      );
      return;
    }
    setEmpFormError(null);
    db.updateEmployee({ ...emp, pin: cleanPin }, userEmail);
    syncCashierRosterEntry({
      name: emp.name,
      role: emp.role,
      pin: cleanPin
    });
    dispatchStaffDirectoryUpdated();
    setEditingPinEmpId(null);
    setEditPinValue('');
    loadAllData();
    setStatusNotice(
      isSw ? `PIN mpya ya ${emp.name} imehifadhiwa.` : `New 4-digit PIN saved for ${emp.name}.`
    );
    setTimeout(() => setStatusNotice(null), 3500);
  };

  // Add items inside replenishment builder
  const handleAppendReplenishItem = (pId: string) => {
    const matched = products.find((p) => p.id === pId);
    if (!matched) return;

    const existing = replenishItems.find((i) => i.productId === pId);
    if (existing) {
      setReplenishItems(replenishItems.map((i) => i.productId === pId ? { ...i, qty: i.qty + 10 } : i));
    } else {
      setReplenishItems([...replenishItems, { productId: pId, qty: 50, cost: matched.costPrice }]);
    }
  };

  // Dispatch PO to system
  const handleReplenishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier || replenishItems.length === 0) return;

    const aggregateTotal = replenishItems.reduce((sum, item) => sum + (item.cost * item.qty), 0);
    const invoicePO = `PO-${Date.now().toString().substring(5)}`;

    const newPO: PurchaseOrder = {
      id: `po-${Date.now()}`,
      poNumber: invoicePO,
      supplierId: selectedSupplier,
      branchId: currentBranch,
      date: new Date().toISOString().split('T')[0],
      status: 'Sent',
      items: replenishItems,
      grandTotal: aggregateTotal
    };

    db.addPurchaseOrder(newPO, userEmail);

    // Reset Forms
    setReplenishItems([]);
    setSelectedSupplier('');
    setShowReplenishForm(false);
    loadAllData();
    setStatusNotice(
      isSw
        ? 'Oda ya Ununuzi (PO) imetumwa kikamilifu kwa msambazaji!'
        : 'Replenishment Purchase Order Issued successfully to supplier!'
    );
    setTimeout(() => setStatusNotice(null), 4000);
  };

  // Confirm goods delivery received -> trigger inventory increments
  const handleGoodsReceived = (poId: string) => {
    db.receivePurchaseOrder(poId, userEmail);
    loadAllData();
    setStatusNotice(
      isSw
        ? 'Shehena imepokewa na bidhaa zimeongezwa kwenye stoki!'
        : 'PO Delivery checked OK: Branch Stocks inflated automatically and expense log entered!'
    );
    setTimeout(() => setStatusNotice(null), 4000);
  };

  // Attendance switches
  const handleMarkAttend = (eId: string, status: 'Present' | 'Absent' | 'Leave' | 'Late') => {
    const today = new Date().toISOString().split('T')[0];
    db.updateEmployeeAttendance(eId, today, status, userEmail);
    loadAllData();
  };

  return (
    <div className="space-y-4">

      {/* Enterprise Module Header & Subtabs */}
      <div className="duka-page-header flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-bold text-lg text-slate-900 tracking-tight leading-snug">
              {isSw ? 'Wasambazaji, Manunuzi & Wafanyakazi (HR)' : 'Suppliers, Procurement & Staff HR'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSw
                ? 'Simamia orodha ya wasambazaji, oda za manunuzi (PO), kuongeza stoki, na mishahara & mahudhurio ya wafanyakazi.'
                : 'Manage vendor directories, purchase orders, inventory replenishment, and staff payroll & attendance.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 gap-1">
          <button
            onClick={() => setProcurementSubTab('procure')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg leading-none flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              procurementSubTab === 'procure'
                ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/70'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className={`h-3.5 w-3.5 ${procurementSubTab === 'procure' ? 'text-emerald-600' : ''}`} />
            <span>{isSw ? 'Manunuzi & Oda (PO)' : 'Procurement & Purchase Orders'}</span>
          </button>

          <button
            onClick={() => setProcurementSubTab('employees')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg leading-none flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              procurementSubTab === 'employees'
                ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/70'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UsersRound className={`h-3.5 w-3.5 ${procurementSubTab === 'employees' ? 'text-emerald-600' : ''}`} />
            <span>
              {isSw ? 'Wafanyakazi, Cashiers & Vyeo' : 'Staff, Cashiers & Roles'}
              {(employees.length + legacyRosterCount) > 0 ? ` (${employees.length + legacyRosterCount})` : ''}
            </span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between">
          <span>{statusNotice}</span>
          <button type="button" onClick={() => setStatusNotice(null)} className="font-bold cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {procurementSubTab === 'procure' && (
        <div className="space-y-4">
          
          {/* Buttons console */}
          <div className="duka-card flex flex-wrap gap-2.5 p-4">
            <button
              onClick={() => setShowAddSupplier(!showAddSupplier)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2.5 rounded-lg flex items-center gap-1.5 leading-none shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{isSw ? 'Sajili Msambazaji Mpya' : 'Register Supply Partner'}</span>
            </button>

            <button
              onClick={() => setShowReplenishForm(!showReplenishForm)}
              className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 text-xs font-semibold px-4 py-2.5 rounded-lg flex items-center gap-1.5 leading-none shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <NotebookPen className="h-4 w-4 text-emerald-600" />
              <span>{isSw ? 'Toa Oda ya Kuongeza Stoki (PO)' : 'Issue Restock Purchase Order (PO)'}</span>
            </button>
          </div>

          {/* New Supplier Overlay */}
          {showAddSupplier && (
            <form onSubmit={handleSaveSupplier} className="duka-card dark:bg-slate-950 p-6 text-xs grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-3 border-b pb-1">
                <span className="font-extrabold text-slate-800 uppercase text-xs">
                  {isSw ? 'Sajili Mshirika wa Ugavi (Msambazaji)' : 'Register Supply Partner'}
                </span>
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'Jina la Msambazaji *' : 'Supplier Name *'}</label>
                <input type="text" value={supName} onChange={(e) => setSupName(e.target.value)} className="w-full bg-slate-50 border p-2 mt-1 rounded-lg" placeholder={isSw ? 'Jina la mwakilishi' : 'Contact Representative'} required />
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'Jina la Kampuni' : 'Company Name'}</label>
                <input type="text" value={supComp} onChange={(e) => setSupComp(e.target.value)} className="w-full bg-slate-50 border p-2 mt-1 rounded-lg" placeholder={isSw ? 'Kampuni ya Usambazaji' : 'Industrial Corp'} />
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'TIN ya Kampuni' : 'Company TIN'}</label>
                <input type="text" value={supTin} onChange={(e) => setSupTin(e.target.value)} className="w-full bg-slate-50 border p-2 mt-1 rounded-lg font-mono" />
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'Namba ya Simu *' : 'Contact Phone *'}</label>
                <input type="text" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} className="w-full bg-slate-50 border p-2 mt-1 rounded-lg" required />
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'Kiwango cha Ubora (1-5)' : 'Partner Rating (1-5)'}</label>
                <input type="number" value={supRating} min="1" max="5" onChange={(e) => setSupRating(Number(e.target.value))} className="w-full border p-2 mt-1 rounded bg-slate-50" />
              </div>
              <div className="md:col-span-3">
                <label className="font-bold text-slate-600">{isSw ? 'Anwani ya Kampuni' : 'Corporate Address'}</label>
                <input type="text" value={supAddr} onChange={(e) => setSupAddr(e.target.value)} className="w-full bg-slate-50 border p-2 mt-1 rounded-lg" />
              </div>
              <div className="md:col-span-3 flex justify-end">
                <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white p-2 px-6 font-bold rounded-lg cursor-pointer">
                  {isSw ? 'Hifadhi Msambazaji' : 'Initialize Supplier agreement'}
                </button>
              </div>
            </form>
          )}

          {/* New Purchase Order Issue replenisher */}
          {showReplenishForm && (
            <form onSubmit={handleReplenishSubmit} className="duka-card dark:bg-slate-950 p-6 text-xs space-y-4">
              <div className="border-b pb-1 flex justify-between">
                <span className="font-extrabold text-xs text-slate-800 uppercase">
                  {isSw ? 'Rasimu ya Oda ya Ununuzi (PO)' : 'Draft Purchase Order'}
                </span>
                <button type="button" onClick={() => setShowReplenishForm(false)} className="text-slate-400 underline font-bold cursor-pointer">
                  {isSw ? 'Funga' : 'Close Drawer'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-slate-600 block">{isSw ? 'Tawi Linalopokea' : 'Delivery Branch'}</label>
                  <strong className="text-sm border-b pb-1 font-sans text-slate-900 dark:text-slate-100 block mt-1 uppercase">
                    {branches.find(b => b.id === currentBranch)?.name || (isSw ? 'Tawi Kuu (HQ)' : 'HQ / Main Branch Depot')}
                  </strong>
                </div>

                <div>
                  <label className="font-bold text-slate-600">{isSw ? 'Chagua Msambazaji Aliyesajiliwa *' : 'Select Registered Supplier *'}</label>
                  <select
                    value={selectedSupplier}
                    onChange={(e) => setSelectedSupplier(e.target.value)}
                    className="w-full bg-slate-50 border p-2 mt-1 rounded-lg"
                    required
                  >
                    <option value="">{isSw ? 'Chagua Msambazaji...' : 'Choose Supplier...'}</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.companyName || (isSw ? 'Kampuni' : 'Corporate')})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Replenish item arrays builder */}
              <div className="space-y-2 border-t pt-4">
                <label className="font-bold text-slate-705 block uppercase text-[10px]">
                  {isSw ? 'Ongeza bidhaa kwenye Oda ya Ununuzi' : 'Add stock lines to Draft PO'}
                </label>
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleAppendReplenishItem(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="bg-slate-50 border p-2 rounded max-w-sm w-full font-semibold"
                >
                  <option value="">{isSw ? 'Chagua Bidhaa ya Kuongeza Stoki...' : 'Insert Product to restock...'}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} [SKU: {p.sku}]</option>
                  ))}
                </select>

                {replenishItems.length > 0 && (
                  <div className="border rounded-xl bg-slate-50/50 p-2 text-xs space-y-2">
                    <div className="flex justify-end">
                      <TableColumnToggle
                        columns={poItemCols}
                        visibleMap={poColCtrl.visibleMap}
                        onToggle={poColCtrl.toggleColumn}
                        onShowAll={poColCtrl.showAllColumns}
                      />
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left bg-white rounded-lg overflow-hidden border">
                        <thead className="bg-slate-100 font-bold border-b">
                          <tr>
                            {poColCtrl.isVisible('product') && <th className="p-2">{isSw ? 'Jina la Bidhaa' : 'Product Name'}</th>}
                            {poColCtrl.isVisible('qty') && <th className="p-2 text-center">{isSw ? 'Idadi' : 'Batch Quantity'}</th>}
                            {poColCtrl.isVisible('cost') && <th className="p-2 text-right">{isSw ? 'Gharama (TZS)' : 'Negotiated Cost (TZS)'}</th>}
                            {poColCtrl.isVisible('total') && <th className="p-2 text-right">{isSw ? 'Jumla' : 'Row Total'}</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {replenishItems.map((item, index) => {
                            const pObj = products.find((p) => p.id === item.productId);
                            return (
                              <tr key={item.productId} className="border-b">
                                {poColCtrl.isVisible('product') && <td className="p-2 font-bold">{pObj?.name}</td>}
                                {poColCtrl.isVisible('qty') && (
                                  <td className="p-2 text-center">
                                    <input
                                      type="number"
                                      value={item.qty}
                                      onChange={(e) => {
                                        const updated = [...replenishItems];
                                        updated[index].qty = Math.max(1, Number(e.target.value));
                                        setReplenishItems(updated);
                                      }}
                                      className="w-16 border rounded text-center p-1"
                                    />
                                  </td>
                                )}
                                {poColCtrl.isVisible('cost') && (
                                  <td className="p-2 text-right">
                                    <input
                                      type="number"
                                      value={item.cost}
                                      onChange={(e) => {
                                        const updated = [...replenishItems];
                                        updated[index].cost = Math.max(0, Number(e.target.value));
                                        setReplenishItems(updated);
                                      }}
                                      className="w-24 border rounded text-right p-1"
                                    />
                                  </td>
                                )}
                                {poColCtrl.isVisible('total') && (
                                  <td className="p-2 text-right font-mono font-bold">
                                    {(item.cost * item.qty).toLocaleString()}
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 px-6 rounded-lg shadow-xs cursor-pointer"
              >
                {isSw ? 'Saini na Tuma Oda ya Ununuzi' : 'Sign & Dispatch Purchase Order'}
              </button>
            </form>
          )}

          {/* Suppliers registry */}
          {suppliers.length === 0 ? (
            <div className="duka-card flex flex-col items-center justify-center p-10 text-center text-slate-400 dark:bg-slate-950">
              <Star className="h-10 w-10 text-slate-300 mb-2" />
              <span className="font-extrabold text-sm uppercase text-slate-500">{t.noData}</span>
              <p className="text-xs text-slate-400 mt-1">
                {isSw
                  ? 'Tafadhali sajili wasambazaji wanaokuletea mizigo ya biashara yako.'
                  : 'Please register suppliers who replenish your hardware, grocery, electronic stocks.'}
              </p>
            </div>
          ) : (
            <div className="duka-card grid grid-cols-1 md:grid-cols-2 gap-6 text-xs dark:bg-slate-950 p-4">
              <div className="space-y-3">
                <span className="font-extrabold text-[10px] text-slate-400 uppercase tracking-widest block border-b pb-1">
                  {isSw ? 'Washirika wa Ugavi (Wasambazaji)' : 'Supply Partners'}
                </span>
                {suppliers.map((s) => (
                  <div key={s.id} className="p-3 bg-slate-50 dark:bg-slate-900 border rounded-lg flex justify-between items-center">
                    <div>
                      <strong className="text-slate-900 dark:text-white text-xs">{s.name}</strong>
                      <p className="text-slate-450 text-[10.5px] mt-0.5">{s.companyName || (isSw ? 'Msambazaji' : 'Retailer Partner')} - {s.phone}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex gap-0.5 text-slate-700">
                        {Array.from({ length: s.rating || 5 }).map((_, i) => (
                          <Star key={i} className="h-3 w-3 fill-slate-700" />
                        ))}
                      </div>
                      {confirmDeleteSupplierId === s.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              db.deleteSupplier(s.id, userEmail);
                              setSuppliers(db.getSuppliers());
                              setConfirmDeleteSupplierId(null);
                            }}
                            className="px-2 py-0.5 bg-slate-900 text-white text-[10px] font-bold rounded cursor-pointer"
                          >
                            {isSw ? 'Futa' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSupplierId(null)}
                            className="px-1.5 py-0.5 bg-slate-200 text-slate-700 text-[10px] font-bold rounded cursor-pointer"
                          >
                            {isSw ? 'Hapana' : 'No'}
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteSupplierId(s.id)}
                          className="p-1 text-slate-400 hover:text-slate-900 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
                          title={isSw ? 'Futa msambazaji' : 'Delete'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Purchase replenishment logs */}
              <div className="space-y-3">
                <span className="font-extrabold text-[10px] text-slate-400 uppercase tracking-widest block border-b pb-1">
                  {isSw ? 'Ufuatiliaji wa Oda za Ununuzi (PO)' : 'Purchase orders replenishment tracker'}
                </span>
                {purchases.length === 0 ? (
                  <p className="text-slate-400 italic text-center py-6">
                    {isSw ? 'Hakuna kumbukumbu za oda za manunuzi bado.' : 'No replenishment log records found.'}
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                    {purchases.map((po) => {
                      const sup = suppliers.find((sp) => sp.id === po.supplierId);
                      return (
                        <div key={po.id} className="p-3 bg-slate-50 dark:bg-slate-900 border rounded-lg flex justify-between items-center">
                          <div>
                            <span className="font-mono font-black text-slate-900 dark:text-white">{po.poNumber}</span>
                            <p className="text-[10px] text-slate-405 mt-0.5">
                              {isSw ? 'Msambazaji:' : 'Supplier:'} {sup?.name || (isSw ? 'Msambazaji' : 'Bulk vendor')} - {isSw ? 'Jumla:' : 'Total:'}{' '}
                              <span className="font-bold text-slate-900 font-mono">TZS {po.grandTotal.toLocaleString()}</span>
                            </p>
                          </div>
                          {po.status === 'Sent' ? (
                            <button
                              onClick={() => handleGoodsReceived(po.id)}
                              className="bg-slate-200 hover:bg-slate-300 text-slate-900 text-[10px] font-bold py-1 px-3 rounded flex items-center gap-1 leading-none shadow-sm cursor-pointer"
                            >
                              <FileCheck className="h-3.5 w-3.5" />
                              <span>{isSw ? 'Thibitisha Mzigo Umefika' : 'Confirm Received'}</span>
                            </button>
                          ) : (
                            <span className="text-[10px] font-black font-mono text-slate-900 bg-slate-200 px-2 py-1 rounded border border-slate-300">
                              {isSw ? 'MZIGO UMEPOKELEWA' : 'GOODS RECEIVED OK'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

        </div>
      )}

      {procurementSubTab === 'employees' && (
        <div className="space-y-4">
          
          <div className="duka-card flex flex-wrap justify-between items-center gap-2 p-4">
            <div>
              <span className="font-bold text-xs text-slate-800 dark:text-slate-200 uppercase block">
                {isSw ? 'Orodha ya Wafanyakazi, Cashiers & Vyeo' : 'Registered Staff, Cashiers & Roles'}
              </span>
              <span className="text-[11px] text-slate-500">
                {isSw
                  ? 'Wafanyakazi wote hapa huonekana moja kwa moja kwenye POS, Shift Modal na Kubadili Cheo.'
                  : 'Synced automatically with POS operator picker, Shift Modal, and Role Switcher.'}
              </span>
            </div>
            <button
              onClick={() => {
                setEmpFormError(null);
                setShowAddEmployee(!showAddEmployee);
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-1.5 leading-none shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{isSw ? 'Sajili Mfanyakazi / Cashier' : 'Add Staff / Cashier'}</span>
            </button>
          </div>

          {legacyRosterCount > 0 && (
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <strong>
                  {isSw
                    ? `Cashier ${legacyRosterCount} wa zamani wamepatikana kutoka Shift Modal.`
                    : `${legacyRosterCount} legacy cashier(s) found from Shift Modal.`}
                </strong>{' '}
                <span>
                  {isSw
                    ? 'Waingize hapa rasmi ili waonekane na namba ya simu, cheo na wadhifa wao.'
                    : 'Import them into the official employee directory for full role & cloud sync.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const imported = importLegacyRosterToEmployees(userEmail);
                  loadAllData();
                  setStatusNotice(
                    isSw
                      ? `Cashier ${imported} wameingizwa rasmi kwenye orodha ya wafanyakazi.`
                      : `Imported ${imported} cashier(s) into the official Employee Directory.`
                  );
                  setTimeout(() => setStatusNotice(null), 4000);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold text-[11px] cursor-pointer shrink-0"
              >
                {isSw ? 'Ingiza Sasa' : 'Import Now'}
              </button>
            </div>
          )}

          {empFormError && (
            <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-red-900 text-xs font-semibold flex items-center justify-between gap-2">
              <span>{empFormError}</span>
              <button type="button" onClick={() => setEmpFormError(null)} className="font-bold cursor-pointer">✕</button>
            </div>
          )}

          {employees.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {(['All', ...ASSIGNABLE_STAFF_ROLES] as const).map((r) => {
                const count = r === 'All' ? employees.length : employees.filter(e => e.role === r).length;
                const active = empRoleFilter === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setEmpRoleFilter(r)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : count > 0
                          ? 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                          : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {r === 'All' ? (isSw ? `Wote (${count})` : `All (${count})`) : `${r} (${count})`}
                  </button>
                );
              })}
            </div>
          )}

          {showAddEmployee && (
            <form onSubmit={handleSaveEmployee} className="duka-card dark:bg-slate-950 p-6 text-xs grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-3 border-b pb-1">
                <span className="font-extrabold text-slate-800 uppercase text-xs">
                  {isSw ? 'Fomu ya Mfanyakazi / Cashier Mpya' : 'New Employee / Cashier Profile'}
                </span>
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'Jina Kamili la Mfanyakazi *' : 'Employee Full Name *'}</label>
                <input type="text" value={empName} onChange={(e) => setEmpName(e.target.value)} className="w-full bg-slate-50 border p-2 mt-1 rounded-lg" required />
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'Wadhifa Katika Mfumo *' : 'Enterprise Role Designation *'}</label>
                <select value={empRole} onChange={(e) => setEmpRole(e.target.value as any)} className="w-full bg-slate-50 border p-2 mt-1 rounded-lg font-bold">
                  <option value="Manager">{isSw ? 'Meneja / Msimamizi wa Tawi' : 'Manager / Branch Supervisor'}</option>
                  <option value="Accountant">{isSw ? 'Mhasibu / Mtunza Fedha' : 'Accountant / Treasurer'}</option>
                  <option value="Cashier">{isSw ? 'Muuzaji (Cashier)' : 'Cashier / Counter Operator'}</option>
                  <option value="Salesperson">{isSw ? 'Mwakilishi wa Mauzo' : 'Salesperson / Representative'}</option>
                  <option value="Storekeeper">{isSw ? 'Mtunza Stoo / Stoki' : 'Storekeeper / Inventory Controller'}</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'Namba ya Simu *' : 'Authorized Phone *'}</label>
                <input type="text" value={empPhone} onChange={(e) => setEmpPhone(e.target.value)} className="w-full bg-slate-50 border p-2 mt-1 rounded-lg font-semibold" required />
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'Barua Pepe (Email)' : 'Secure SSO Email'}</label>
                <input type="email" value={empEmail} onChange={(e) => setEmpEmail(e.target.value)} className="w-full bg-slate-50 border p-2.5 mt-1 rounded-lg" placeholder="email@enterprise.com" />
              </div>
              <div>
                <label className="font-bold text-slate-600">{isSw ? 'Mshahara wa Mwezi (TZS)' : 'Agreed Base Salary (TZS / Month)'}</label>
                <input type="number" value={empSalary || ''} onChange={(e) => setEmpSalary(Number(e.target.value))} className="w-full bg-slate-50 border p-2.5 mt-1 rounded-lg font-mono font-bold text-slate-900" />
              </div>
              <div>
                <label className="font-bold text-slate-600 flex items-center gap-1">
                  <KeyRound className="h-3.5 w-3.5 text-slate-700" />
                  <span>{isSw ? 'PIN ya Kuingia (Tarakimu 4) *' : 'Personal Login PIN (4 Digits) *'}</span>
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={empPin}
                  onChange={(e) => setEmpPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full bg-slate-50 border p-2.5 mt-1 rounded-lg font-mono font-bold tracking-widest text-center"
                  placeholder="••••"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  {isSw ? 'Atatumia PIN hii kuingia kwenye cheo chake mtandaoni & offline.' : 'Used to unlock their role & account both online & offline.'}
                </span>
              </div>
              <div className="lg:col-span-3 flex justify-end">
                <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white p-2.5 px-6 font-semibold rounded-lg shadow-xs cursor-pointer">
                  {isSw ? 'Sajili Mfanyakazi & Funga Ruhusa' : 'Onboard Employee & Lock Permissions'}
                </button>
              </div>
            </form>
          )}

          {employees.length === 0 ? (
            <div className="duka-card flex flex-col items-center justify-center p-12 text-center text-slate-400 dark:bg-slate-950">
              <UsersRound className="h-10 w-10 text-slate-300 mb-2" />
              <span className="font-extrabold text-sm uppercase text-slate-500">{t.noData}</span>
              <p className="text-xs text-slate-400 mt-1">
                {isSw
                  ? 'Sajili wafanyakazi wako ili kufuatilia mahudhurio ya kila siku, ruhusa za mfumo, na mishahara.'
                  : 'Onboard staff members to log daily attendance sheets, lock role permissions, and track salaries.'}
              </p>
            </div>
          ) : (
            <div className="duka-card grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs dark:bg-slate-950 p-4">
              
              {/* Daily attendance board - Col 8 */}
              <div className="lg:col-span-8 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-1.5">
                  <span className="font-extrabold text-[10px] text-slate-400 uppercase tracking-widest block">{t.attendance}</span>
                  <TableColumnToggle
                    columns={staffCols}
                    visibleMap={staffColCtrl.visibleMap}
                    onToggle={staffColCtrl.toggleColumn}
                    onShowAll={staffColCtrl.showAllColumns}
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 font-bold border-b text-slate-500">
                      <tr>
                        {staffColCtrl.isVisible('employee') && <th className="p-2">{isSw ? 'Mfanyakazi' : 'Employee'}</th>}
                        {staffColCtrl.isVisible('role') && <th className="p-2">{isSw ? 'Wadhifa' : 'Assigned ERP role'}</th>}
                        {staffColCtrl.isVisible('salary') && <th className="p-2 text-right">{isSw ? 'Mshahara' : 'Base Salary'}</th>}
                        {staffColCtrl.isVisible('attendance') && <th className="p-2 text-center">{isSw ? 'Weka Mahudhurio ya Leo' : 'Mark attendance Today'}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y text-slate-800">
                      {employees
                        .filter((em) => empRoleFilter === 'All' || em.role === empRoleFilter)
                        .map((em) => {
                        const today = new Date().toISOString().split('T')[0];
                        const checked = em.attendance[today];
                        return (
                          <tr key={em.id}>
                            {staffColCtrl.isVisible('employee') && (
                              <td className="p-2">
                                <div className="font-bold text-slate-900">{em.name}</div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                                  {em.phone && <span className="text-slate-500 font-mono">{em.phone}</span>}
                                  <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded font-semibold ${em.pin ? 'bg-slate-200 text-slate-900 border border-slate-300' : 'bg-slate-100 text-slate-700 border border-dashed border-slate-400'}`}>
                                    <Lock className="h-2.5 w-2.5" />
                                    {em.pin ? (isSw ? 'PIN Imewekwa' : 'PIN Set') : (isSw ? 'Hana PIN' : 'No PIN')}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPinEmpId(editingPinEmpId === em.id ? null : em.id);
                                      setEditPinValue('');
                                    }}
                                    className="text-slate-800 hover:underline font-bold cursor-pointer"
                                  >
                                    {em.pin ? (isSw ? 'Badili PIN' : 'Edit PIN') : (isSw ? 'Weka PIN' : 'Set PIN')}
                                  </button>
                                  {confirmDeleteEmpId === em.id ? (
                                    <span className="inline-flex items-center gap-1 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteEmployee(em)}
                                        className="font-bold text-red-700 hover:underline cursor-pointer"
                                      >
                                        {isSw ? 'Futa' : 'Delete'}
                                      </button>
                                      <span className="text-slate-300">|</span>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteEmpId(null)}
                                        className="text-slate-600 cursor-pointer"
                                      >
                                        {isSw ? 'Hapana' : 'No'}
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteEmpId(em.id)}
                                      className="text-red-600 hover:underline font-semibold cursor-pointer inline-flex items-center gap-0.5"
                                    >
                                      <Trash2 className="h-2.5 w-2.5" />
                                      <span>{isSw ? 'Ondoa' : 'Remove'}</span>
                                    </button>
                                  )}
                                </div>
                                {editingPinEmpId === em.id && (
                                  <div className="mt-1.5 flex items-center gap-1.5">
                                    <input
                                      type="password"
                                      inputMode="numeric"
                                      maxLength={4}
                                      value={editPinValue}
                                      onChange={e => setEditPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                      placeholder="PIN (4)"
                                      className="w-20 bg-slate-50 border border-slate-300 rounded px-2 py-1 text-[11px] font-mono text-center"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateEmployeePin(em)}
                                      className="px-2 py-1 bg-slate-900 text-white rounded text-[10px] font-bold cursor-pointer"
                                    >
                                      {isSw ? 'Hifadhi' : 'Save'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => { setEditingPinEmpId(null); setEditPinValue(''); }}
                                      className="px-1.5 py-1 text-slate-500 text-[10px] cursor-pointer"
                                    >
                                      {isSw ? 'Ghairi' : 'Cancel'}
                                    </button>
                                  </div>
                                )}
                              </td>
                            )}
                            {staffColCtrl.isVisible('role') && (
                              <td className="p-2">
                                <select
                                  value={em.role}
                                  onChange={(e) => handleUpdateEmployeeRole(em, e.target.value as UserRole)}
                                  className="px-2 py-1 bg-slate-100 text-slate-900 border border-slate-300 rounded-md font-bold text-[10.5px] cursor-pointer focus:outline-none focus:ring-1 focus:ring-slate-900"
                                  aria-label={isSw ? `Badili cheo cha ${em.name}` : `Change role for ${em.name}`}
                                >
                                  {ASSIGNABLE_STAFF_ROLES.map((r) => (
                                    <option key={r} value={r}>{r}</option>
                                  ))}
                                </select>
                              </td>
                            )}
                            {staffColCtrl.isVisible('salary') && (
                              <td className="p-2 text-right font-mono font-bold text-slate-700">TZS {em.salary.toLocaleString()}</td>
                            )}
                            {staffColCtrl.isVisible('attendance') && (
                              <td className="p-2 text-center flex justify-center gap-1.5 pt-3">
                                {([
                                  { id: 'Present' as const, sw: 'Y', en: 'P', titleSw: 'Yupo', titleEn: 'Present' },
                                  { id: 'Absent' as const, sw: 'H', en: 'A', titleSw: 'Hayupo', titleEn: 'Absent' },
                                  { id: 'Late' as const, sw: 'C', en: 'L', titleSw: 'Amechelewa', titleEn: 'Late' },
                                  { id: 'Leave' as const, sw: 'R', en: 'L', titleSw: 'Ruhusa', titleEn: 'Leave' }
                                ]).map((st) => (
                                  <button
                                    key={st.id}
                                    type="button"
                                    title={isSw ? st.titleSw : st.titleEn}
                                    onClick={() => handleMarkAttend(em.id, st.id)}
                                    className={`text-[9.5px] p-1 px-2 border rounded-md font-bold transition-all cursor-pointer ${
                                      checked === st.id
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    {isSw ? st.sw : st.en}
                                  </button>
                                ))}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Staff Leave requests - Col 4 */}
              <div className="lg:col-span-4 space-y-3">
                <span className="font-extrabold text-[10px] text-slate-400 uppercase tracking-widest block border-b pb-1">{t.leaveRequests}</span>
                <p className="text-[10px] text-slate-400">
                  {isSw
                    ? 'Simamia maombi ya likizo au ruhusa yanayowasilishwa na wafanyakazi.'
                    : 'Manage leaving declarations submitted by on-boarded employees securely.'}
                </p>
                <div className="border border-dashed p-3 text-center text-slate-400 rounded-lg py-8">
                  {isSw
                    ? 'Hakuna maombi mapya ya likizo yanayosubiri idhini ya mmiliki kwa sasa.'
                    : 'No active leave proposals awaiting owner authorization at this timestamp.'}
                </div>
              </div>

            </div>
          )}

        </div>
      )}

    </div>
  );
}
