import React from 'react';

export interface KpiData {
  ordersToday: number;
  ordersTrend: string;
  grossSalesTodayPaise: number;
  salesBreakdown: string;
  avgOrderValuePaise: number;
  aovLiftPercentage: string;
  qrAdoptionRate: number;
}

interface KpiMetricsGridProps {
  data: KpiData;
}

export const KpiMetricsGrid: React.FC<KpiMetricsGridProps> = ({ data }) => {
  return (
    <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Orders */}
          <div className="bg-white border border-neutral-200 p-4 rounded">
            <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
              TODAY'S ORDERS
            </span>
            <div className="text-2xl font-bold text-neutral-900 mt-1">{data.ordersToday}</div>
            <div className="text-xs text-emerald-600 font-bold mt-1">{data.ordersTrend}</div>
          </div>

          {/* Gross Sales */}
              <div className="bg-white border border-neutral-200 p-4 rounded">
                <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                  GROSS SALES (TODAY)
                </span>
                  <div className="text-2xl font-bold text-neutral-900 mt-1">
                    ₹{(data.grossSalesTodayPaise / 100).toLocaleString('en-IN')}
                  </div>
                  <div className="text-xs text-emerald-600 font-bold mt-1">{data.salesBreakdown}</div>
                </div>

                {/* AOV */}
                    <div className="bg-white border border-neutral-200 p-4 rounded">
                      <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                        AVERAGE ORDER VALUE
                      </span>
                        <div className="text-2xl font-bold text-neutral-900 mt-1">
                          ₹{(data.avgOrderValuePaise / 100).toFixed(0)}
                        </div>
                        <div className="text-xs text-emerald-600 font-bold mt-1">
                          ↑ +{data.aovLiftPercentage} (Upsell lift)
                        </div>
                      </div>

                      {/* QR Adoption Rate */}
                          <div className="bg-white border border-neutral-200 p-4 rounded">
                            <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                              QR ADOPTION RATE
                            </span>
                            <div className="text-2xl font-bold text-[#E11D23] mt-1">{data.qrAdoptionRate}%</div>
                            <div className="text-xs text-neutral-500 font-normal mt-1">Target: &gt; 60% per PRD</div>
                          </div>
                        </section>
                        );
};
