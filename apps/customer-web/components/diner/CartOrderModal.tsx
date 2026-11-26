import React from 'react';
import { CartItem, OrderProgressStatus } from '../../types/menu';
import { OrderLiveTracker } from './OrderLiveTracker';

interface CartOrderModalProps {
  isOpen: boolean;
  tableNumber: string;
  spaceType?: 'TABLE' | 'ROOM';
  cartItems: CartItem[];
  orderStatus: OrderProgressStatus | null;
  onClose: () => void;
  onPlaceOrder: () => void;
  onPayOnline: () => void;
  onPayCash: () => void;
}

export const CartOrderModal: React.FC<CartOrderModalProps> = ({
  isOpen,
  tableNumber,
  spaceType = 'TABLE',
  cartItems,
  orderStatus,
  onClose,
  onPlaceOrder,
  onPayOnline,
  onPayCash,
}) => {
  if (!isOpen) return null;

  const spaceLabel = spaceType === 'ROOM' ? `ROOM ${tableNumber}` : `TABLE ${tableNumber}`;

  const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const gst = Math.round(subtotal * 0.05);
  const grandTotal = subtotal + gst;

  const isOrderPlaced = orderStatus !== null;

  return (
        <div className="fixed inset-0 bg-neutral-900/60 z-50 flex flex-col justify-end">
          <div className="bg-white rounded-t max-h-[92%] flex flex-col max-w-md mx-auto w-full shadow-2xl">

            {/* Top Header */}
              <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
                <div>
                  <span className="font-bold text-sm text-neutral-900 uppercase tracking-wider">
                    {spaceLabel} • SHARED TAB
                  </span>
                  <p className="text-[11px] text-neutral-500 font-normal">
                    Items ordered from this table QR session
                  </p>
                </div>
                <button
                  onClick={onClose}
                  className="text-neutral-500 hover:text-neutral-900 font-bold text-xs uppercase tracking-wider px-2 py-1"
                >
                  ✕ Close
                </button>
              </div>

              {/* Scrollable Content */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">

                  {/* Live Order Tracker if order is active */}
                  {isOrderPlaced && (
                    <OrderLiveTracker status={orderStatus} estimatedMinutes={10} />
                  )}

                  {/* Items on Table */}
                      <div className="border border-neutral-200 rounded p-3 bg-white">
                        <h4 className="text-xs font-bold text-neutral-900 uppercase tracking-wider mb-2">
                          ITEMS IN CURRENT ORDER
                        </h4>

                          <div className="space-y-2 text-xs divide-y divide-neutral-100">
                            {cartItems.map((item) => (
                              <div key={item.id} className="pt-2 first:pt-0 flex justify-between items-start">
                                <div>
                                  <div className="font-bold text-neutral-900">
                                    {item.quantity}x {item.menuItem.name}
                                  </div>
                                  <div className="text-[11px] text-neutral-500 font-normal">{item.portion}</div>
                                  {item.kitchenNote && (
                      <div className="text-[11px] text-red-600 font-normal mt-0.5">
                        Note: {item.kitchenNote}
                      </div>
                    )}
                  </div>
                  <span className="font-bold text-neutral-900 tracking-wide">
                    ₹{(item.price * item.quantity).toFixed(2)}
                  </span>
                </div>
                                  ))}
                                </div>
                              </div>

          {/* Bill Summary */ }
                              < div className = "border border-neutral-200 rounded p-3 bg-neutral-50 space-y-1.5 text-xs" >
            <div className="flex justify-between text-neutral-600 font-normal">
              <span>Item Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-neutral-600 font-normal">
              <span>GST (5%)</span>
              <span>₹{gst.toFixed(2)}</span>
            </div>
            <div className="border-t border-neutral-200 pt-2 flex justify-between font-bold text-sm text-neutral-900">
              <span>TOTAL PAYABLE</span>
              <span className="tracking-wide">₹{grandTotal.toFixed(2)}</span>
            </div>
          </div>
                        </div>

                            {/* Action Bottom Bar */ }
                            < div className="p-4 border-t border-neutral-200 bg-white space-y-2">
                          {!isOrderPlaced ? (
                            <button
                              onClick={onPlaceOrder}
                              type="button"
                              className="w-full bg-[#E11D23] hover:bg-red-700 text-white font-bold py-3 rounded text-xs uppercase tracking-wider transition-colors active:bg-red-800"
                            >
                              SEND ORDER TO KITCHEN (₹{grandTotal.toFixed(2)}) →
                            </button>
                          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onPayOnline}
                type="button"
                className="bg-neutral-900 hover:bg-neutral-800 text-white font-bold py-2.5 rounded text-xs uppercase tracking-wider transition-colors"
              >
                PAY VIA UPI / CARD
              </button>
              <button
                onClick={onPayCash}
                type="button"
                className="bg-white border border-neutral-300 hover:border-neutral-900 text-neutral-900 font-bold py-2.5 rounded text-xs uppercase tracking-wider transition-colors"
              >
                REQUEST CASH BILL
              </button>
            </div>
          )}
                      </div>
                  </div>
                </div>
                );
};
