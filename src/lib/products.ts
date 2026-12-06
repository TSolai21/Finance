// RAM Finance Loan Products Master & Financial Calculations

export interface MicroFinanceProduct {
  id?: string
  amount: number
  tenure: number // in weeks
  ewi: number
  processingFeePercent: number
}

// 15 Standard Micro Finance products as required by SRS Section 3
export const STANDARD_MICRO_FINANCE_PRODUCTS: MicroFinanceProduct[] = [
  { amount: 10000, tenure: 20, ewi: 630, processingFeePercent: 3.0 },
  { amount: 10000, tenure: 15, ewi: 820, processingFeePercent: 3.0 },
  { amount: 15000, tenure: 25, ewi: 750, processingFeePercent: 3.0 },
  { amount: 15000, tenure: 30, ewi: 630, processingFeePercent: 3.0 },
  { amount: 20000, tenure: 25, ewi: 990, processingFeePercent: 3.0 },
  { amount: 20000, tenure: 30, ewi: 830, processingFeePercent: 3.0 },
  { amount: 20000, tenure: 40, ewi: 630, processingFeePercent: 3.0 },
  { amount: 25000, tenure: 25, ewi: 1230, processingFeePercent: 3.0 },
  { amount: 25000, tenure: 30, ewi: 1030, processingFeePercent: 3.0 },
  { amount: 25000, tenure: 40, ewi: 790, processingFeePercent: 3.0 },
  { amount: 30000, tenure: 25, ewi: 1450, processingFeePercent: 3.0 },
  { amount: 30000, tenure: 30, ewi: 1230, processingFeePercent: 3.0 },
  { amount: 30000, tenure: 40, ewi: 930, processingFeePercent: 3.0 },
  { amount: 30000, tenure: 52, ewi: 730, processingFeePercent: 3.0 },
  { amount: 30000, tenure: 60, ewi: 640, processingFeePercent: 3.0 },
]

export const PRODUCT_TYPES = ['Micro Finance', 'LAP', 'Monthly Interest'] as const
export type ProductType = typeof PRODUCT_TYPES[number]

export interface LAPTerms {
  loanAmount: number
  interestRateMonthly: number // e.g. 2%
  tenureMonths: number
  emiAmount: number
  emiDates: number[] // default [5, 10]
  processingFeePercent: number // 2.5%
  foreclosureChargesPercent: number // 2.0%
}

export interface MonthlyInterestTerms {
  principalAmount: number
  monthlyInterestRate: number // e.g. 2.5%
  repaymentMode: 'Bullet' | 'Monthly Interest'
  disbursementDate: string
}

/**
 * Calculates LAP late delay charges:
 * "If EMI is delayed beyond 3 days, an additional 2% applies to delayed days only."
 * Delay Penalty = EMI * 2% * (Delayed Days / 30)
 */
export function calculateLAPDelayCharge(emiAmount: number, daysDelayed: number, lateRatePercent: number = 2.0): number {
  const GRACE_PERIOD_DAYS = 3
  if (daysDelayed <= GRACE_PERIOD_DAYS) return 0
  const chargeableDays = daysDelayed // or daysDelayed - GRACE_PERIOD_DAYS based on policy, standard: delayed days only
  const charge = (emiAmount * (lateRatePercent / 100) * chargeableDays) / 30
  return Math.round(charge * 100) / 100
}

/**
 * Calculates Processing Fee:
 * - Micro Finance: 3.0% for 1st Cycle, 2.5% for Subsequent Cycles / Existing Customers
 * - LAP: 2.5%
 * - Monthly Interest / Bullet Payment: 0% (Client feedback: "This loan does not have a first EMI or a processing fee")
 */
export function calculateProcessingFee(
  productType: ProductType,
  amount: number,
  isExistingCustomer: boolean = false,
  _repaymentMode?: 'Bullet' | 'Monthly Interest'
): number {
  if (productType === 'Micro Finance') {
    return Math.round(amount * (isExistingCustomer ? 0.025 : 0.03))
  } else if (productType === 'LAP') {
    return Math.round(amount * 0.025) // 2.5%
  } else {
    // Bullet / Monthly Interest loan has 0% processing fee
    return 0
  }
}

/**
 * Calculates Foreclosure charges for LAP:
 * 2% of principal outstanding
 */
export function calculateForeclosureCharge(principalOutstanding: number): number {
  return Math.round(principalOutstanding * 0.02)
}

/**
 * Calculates Diminishing (Reducing) Balance EMI for LAP using Yearly Interest Rate (%)
 * Formula: EMI = P * r * (1 + r)^n / ((1 + r)^n - 1), where r = annualRate / 12 / 100
 */
export function calculateDiminishingEMI(
  principal: number,
  annualRatePercent: number,
  tenureMonths: number
): number {
  if (!principal || principal <= 0 || !tenureMonths || tenureMonths <= 0) return 0
  const monthlyRate = annualRatePercent / 12 / 100
  if (monthlyRate <= 0) {
    return Math.round(principal / tenureMonths)
  }
  const factor = Math.pow(1 + monthlyRate, tenureMonths)
  const emi = (principal * monthlyRate * factor) / (factor - 1)
  return Math.round(emi)
}

export interface DiminishingScheduleRow {
  installment: number
  emi: number
  principalComponent: number
  interestComponent: number
  closingBalance: number
}

/**
 * Generates month-by-month Diminishing Balance amortization schedule for LAP
 */
export function generateDiminishingSchedule(
  principal: number,
  annualRatePercent: number,
  tenureMonths: number
): DiminishingScheduleRow[] {
  const rows: DiminishingScheduleRow[] = []
  if (!principal || principal <= 0 || !tenureMonths || tenureMonths <= 0) return rows

  const monthlyRate = annualRatePercent / 12 / 100
  const emi = calculateDiminishingEMI(principal, annualRatePercent, tenureMonths)
  let balance = principal

  for (let i = 1; i <= tenureMonths; i++) {
    const interestComponent = Math.round(balance * monthlyRate)
    let principalComponent = emi - interestComponent
    let actualEmi = emi

    if (i === tenureMonths || principalComponent > balance) {
      principalComponent = Math.max(0, Math.round(balance))
      actualEmi = principalComponent + interestComponent
    }

    balance = Math.max(0, Math.round(balance - principalComponent))
    rows.push({
      installment: i,
      emi: actualEmi,
      principalComponent,
      interestComponent,
      closingBalance: balance
    })
  }
  return rows
}

/**
 * Monthly Interest Loan Part Payment & Recalculation:
 * Ongoing monthly interest recalculates on remaining principal:
 * New Monthly Interest = Remaining Principal * (Monthly Rate / 100)
 */
export function recalculateMonthlyInterest(remainingPrincipal: number, monthlyRatePercent: number): number {
  return Math.round((remainingPrincipal * (monthlyRatePercent / 100)) * 100) / 100
}

/**
 * Monthly Interest Loan Full Closure Settlement:
 * Closure = Principal Outstanding + Accrued Interest + Arrears + Other charges
 */
export function calculateMonthlyLoanClosureAmount(
  principalOutstanding: number,
  accruedInterest: number,
  arrears: number = 0,
  charges: number = 0
): number {
  return Math.round((principalOutstanding + accruedInterest + arrears + charges) * 100) / 100
}
