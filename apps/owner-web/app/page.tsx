'use client';

import React, { useState } from 'react';
import { useOwnerDashboard, OwnerTableItem } from '@/hooks/useOwnerDashboard';
import { OwnerHeader } from '@/components/layout/OwnerHeader';
import { OwnerNavbar } from '@/components/layout/OwnerNavbar';
import { KpiMetricsGrid } from '@/components/metrics/KpiMetricsGrid';
import { LiveOrderFeedTable } from '@/components/orders/LiveOrderFeedTable';
import { QuickStockControl } from '@/components/menu/QuickStockControl';
import { Toast } from '@/components/ui/Toast';

export default function OwnerDashboardPage() {
  const {
    activeTab,
    setActiveTab,
    restaurantName,
    restaurantContactPhone,
    updateRestaurantContactPhone,
    isConnected,
    toastMessage,
    triggerToast,
    stockItems,
    toggleStock,
    addMenuItem,
    orders,
    tables,
    createSpace,
    updateSpace,
    deleteSpace,
    kpis,
  } = useOwnerDashboard('wharf');

  // Add Menu Item form state
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Starters');
  const [newItemIsVeg, setNewItemIsVeg] = useState(true);

  // Add/Edit Table & Room form state
  const [editingTable, setEditingTable] = useState<OwnerTableItem | null>(null);
  const [spaceType, setSpaceType] = useState<'TABLE' | 'ROOM'>('TABLE');
  const [spaceNum, setSpaceNum] = useState('');
  const [spaceSection, setSpaceSection] = useState('Main Dining');
  const [spaceCapacity, setSpaceCapacity] = useState('4');
  const [spaceFloor, setSpaceFloor] = useState('1');

  // Restaurant Contact Number state (for Hotel Room Call Restaurant button)
  const [contactPhoneInput, setContactPhoneInput] = useState('');
  const [isSavingPhone, setIsSavingPhone] = useState(false);

  React.useEffect(() => {
    setContactPhoneInput(restaurantContactPhone || '');
  }, [restaurantContactPhone]);

  const handleSaveContactPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = contactPhoneInput.trim();
    if (!cleaned) {
      triggerToast('Enter a restaurant phone number.');
      return;
    }
    setIsSavingPhone(true);
    try {
      await updateRestaurantContactPhone(cleaned);
    } finally {
      setIsSavingPhone(false);
    }
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(newItemPrice);
    if (!newItemName.trim() || !price || price <= 0) {
      triggerToast('Enter valid dish name and price.');
      return;
    }
    const ok = await addMenuItem({
      name: newItemName.trim(),
      price,
      categoryName: newItemCategory.trim() || 'Uncategorized',
      isVeg: newItemIsVeg,
    });
    if (ok) {
      setNewItemName('');
      setNewItemPrice('');
    }
  };

  const startEditTable = (t: OwnerTableItem) => {
    setEditingTable(t);
    setSpaceType(t.type);
    setSpaceNum(t.tableNumber);
    setSpaceSection(t.sectionName);
    setSpaceCapacity(String(t.capacity || 4));
    setSpaceFloor(t.floorNumber || '1');
  };

  const resetTableForm = () => {
    setEditingTable(null);
    setSpaceType('TABLE');
    setSpaceNum('');
    setSpaceSection('Main Dining');
    setSpaceCapacity('4');
    setSpaceFloor('1');
  };

  const handleSaveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spaceNum.trim()) {
      triggerToast('Enter a table or room number.');
      return;
    }
    const section = spaceType === 'ROOM' ? `Floor ${spaceFloor || '1'}` : spaceSection;
    if (editingTable) {
      const ok = await updateSpace(editingTable.id, {
        type: spaceType,
        tableNumber: spaceNum.trim(),
        sectionName: section,
        capacity: spaceType === 'ROOM' ? 2 : parseInt(spaceCapacity, 10) || 4,
        floorNumber: spaceType === 'ROOM' ? spaceFloor || '1' : null,
      });
      if (ok) resetTableForm();
    } else {
      const ok = await createSpace({
        type: spaceType,
        tableNumber: spaceNum.trim(),
        sectionName: section,
        capacity: spaceType === 'ROOM' ? 2 : parseInt(spaceCapacity, 10) || 4,
        floorNumber: spaceType === 'ROOM' ? spaceFloor || '1' : undefined,
      });
      if (ok) resetTableForm();
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      <Toast message={toastMessage} />

      <OwnerHeader
        restaurantName={restaurantName || 'Restaurant Dashboard'}
        outletLocation="Partner Portal"
        shiftPin="LIVE"
        onDownloadQRs={() => {
          setActiveTab('tables');
          triggerToast(`Showing ${tables.length} active Table & Room QRs.`);
        }}
      />

      <OwnerNavbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        pendingOrdersCount={orders.length}
      />

      <main className="max-w-7xl mx-auto w-full p-6 space-y-6">
        {activeTab === 'overview' && (
          <>
            <KpiMetricsGrid data={kpis} />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <LiveOrderFeedTable orders={orders} isConnected={isConnected} />
              </div>

              <div className="space-y-6">
                <QuickStockControl
                  items={stockItems}
                  onToggleStock={toggleStock}
                  onOpenFullEditor={() => setActiveTab('menu')}
                />

                <form
                  onSubmit={handleSaveContactPhone}
                  className="bg-white border border-neutral-200 rounded p-4 space-y-3"
                >
                  <div>
                    <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                      RESTAURANT CALL NUMBER
                    </h3>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Shown on the Call Restaurant button for hotel room QRs
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={contactPhoneInput}
                      onChange={(e) => setContactPhoneInput(e.target.value)}
                      placeholder="+91 98200 00001"
                      className="flex-1 min-w-0 border border-neutral-300 rounded px-3 py-2 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                    />
                    <button
                      type="submit"
                      disabled={isSavingPhone}
                      className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-white rounded text-[11px] font-bold uppercase tracking-wider shrink-0"
                    >
                      {isSavingPhone ? 'SAVING...' : 'SAVE'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </>
        )}

        {activeTab === 'orders' && (
          <LiveOrderFeedTable orders={orders} isConnected={isConnected} />
        )}

        {activeTab === 'menu' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleSaveMenuItem}
              className="bg-white border border-neutral-200 rounded p-4 space-y-3 h-fit"
            >
              <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                ADD MENU ITEM
              </h3>
              <div>
                <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                  DISH NAME
                </label>
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="e.g. Chicken Xacuti"
                  className="w-full border border-neutral-300 rounded px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                    PRICE (₹)
                  </label>
                  <input
                    type="number"
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                    placeholder="380"
                    className="w-full border border-neutral-300 rounded px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                    CATEGORY
                  </label>
                  <input
                    type="text"
                    value={newItemCategory}
                    onChange={(e) => setNewItemCategory(e.target.value)}
                    placeholder="Main Courses"
                    className="w-full border border-neutral-300 rounded px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700">
                <input
                  type="checkbox"
                  checked={newItemIsVeg}
                  onChange={(e) => setNewItemIsVeg(e.target.checked)}
                />
                Vegetarian Dish
              </label>
              <button
                type="submit"
                className="w-full py-2 bg-[#E11D23] hover:bg-red-700 text-white rounded text-xs font-bold uppercase tracking-wider"
              >
                SAVE ITEM TO DATABASE
              </button>
            </form>

            <div className="lg:col-span-2">
              <QuickStockControl
                items={stockItems}
                onToggleStock={toggleStock}
                onOpenFullEditor={() => triggerToast(`${stockItems.length} total items loaded.`)}
              />
            </div>
          </div>
        )}

        {activeTab === 'tables' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleSaveTable}
              className="bg-white border border-neutral-200 rounded p-4 space-y-3 h-fit"
            >
              <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                {editingTable ? `EDIT ${editingTable.type} ${editingTable.tableNumber}` : 'ADD TABLE OR HOTEL ROOM'}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSpaceType('TABLE')}
                  className={`py-2 rounded text-xs font-bold border ${spaceType === 'TABLE'
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-neutral-300 text-neutral-700'
                    }`}
                >
                  Dining Table
                </button>
                <button
                  type="button"
                  onClick={() => setSpaceType('ROOM')}
                  className={`py-2 rounded text-xs font-bold border ${spaceType === 'ROOM'
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-neutral-300 text-neutral-700'
                    }`}
                >
                  Hotel Room
                </button>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                  {spaceType === 'ROOM' ? 'ROOM NUMBER' : 'TABLE NUMBER'}
                </label>
                <input
                  type="text"
                  value={spaceNum}
                  onChange={(e) => setSpaceNum(e.target.value)}
                  placeholder={spaceType === 'ROOM' ? 'e.g. 205' : 'e.g. 12'}
                  className="w-full border border-neutral-300 rounded px-3 py-2 text-xs"
                />
              </div>
              {spaceType === 'ROOM' ? (
                <div>
                  <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                    FLOOR
                  </label>
                  <input
                    type="text"
                    value={spaceFloor}
                    onChange={(e) => setSpaceFloor(e.target.value)}
                    placeholder="1"
                    className="w-full border border-neutral-300 rounded px-3 py-2 text-xs"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                      SECTION
                    </label>
                    <input
                      type="text"
                      value={spaceSection}
                      onChange={(e) => setSpaceSection(e.target.value)}
                      className="w-full border border-neutral-300 rounded px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-600 mb-1">
                      CAPACITY
                    </label>
                    <input
                      type="number"
                      value={spaceCapacity}
                      onChange={(e) => setSpaceCapacity(e.target.value)}
                      className="w-full border border-neutral-300 rounded px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                {editingTable && (
                  <button
                    type="button"
                    onClick={resetTableForm}
                    className="flex-1 py-2 border border-neutral-300 rounded text-xs font-bold text-neutral-700"
                  >
                    CANCEL
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 py-2 bg-[#E11D23] hover:bg-red-700 text-white rounded text-xs font-bold uppercase tracking-wider"
                >
                  {editingTable ? 'SAVE CHANGES' : 'CREATE & GENERATE QR'}
                </button>
              </div>
            </form>

            <div className="lg:col-span-2 bg-white border border-neutral-200 rounded p-4">
              <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider mb-3">
                TABLES & HOTEL ROOMS ({tables.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {tables.map((t) => (
                  <div
                    key={t.id}
                    className="border border-neutral-200 rounded p-3 flex items-center justify-between bg-neutral-50"
                  >
                    <div>
                      <div className="text-xs font-bold text-neutral-900">
                        {t.type === 'ROOM' ? `ROOM ${t.tableNumber}` : `TABLE ${t.tableNumber}`}
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        {t.type === 'ROOM'
                          ? `Floor ${t.floorNumber || '1'}`
                          : `${t.sectionName} • ${t.capacity} Seats`}
                      </div>
                      <div className="text-[10px] text-neutral-400 mt-1">{t.status}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEditTable(t)}
                        className="px-2.5 py-1 border border-neutral-300 bg-white rounded text-[10px] font-bold text-neutral-800 hover:border-neutral-900"
                      >
                        EDIT
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const label = `${t.type === 'ROOM' ? 'Room' : 'Table'} ${t.tableNumber}`;
                          if (window.confirm(`Delete ${label}?`)) {
                            deleteSpace(t.id, label);
                          }
                        }}
                        className="px-2.5 py-1 border border-red-300 bg-red-50 rounded text-[10px] font-bold text-[#E11D23]"
                      >
                        DELETE
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
