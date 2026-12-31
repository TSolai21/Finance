"use client";

import { notify, clearChanges, useWrite } from "@/components/ui/Feedback";
import { useMoneyDisplay } from "@/store/amountPrivacy";
import { ContentLoader, SkeletonText } from '@/components/ui/ContentLoader'
import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Steps } from '@/components/ui/Steps'
import Link from 'next/link'
import { MapPin as MapPinIcon } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Select from 'react-select'
import { supabase } from '@/lib/supabase'
import { customSelectStyles } from '@/components/ui/SelectStyles'
import {
  STANDARD_MICRO_FINANCE_PRODUCTS,
  MicroFinanceProduct,
  calculateProcessingFee,
  calculateDiminishingEMI
} from '@/lib/products'
import { generateNextLoanId, getCustomerNextCycle } from '@/lib/idGenerator'

const LAP_EMI_DATE_OPTIONS = [
  { value: '5th', label: '5th of every month' },
  { value: '10th', label: '10th of every month' }
]

const MONTHLY_REPAYMENT_OPTIONS = [
  { value: 'Monthly Interest', label: 'Monthly Interest + Part Payment' },
  { value: 'Bullet', label: 'Bullet Payment at Maturity' }
]

const MEETING_DAY_OPTIONS = [
  { value: 'Monday', label: 'Monday' },
  { value: 'Tuesday', label: 'Tuesday' },
  { value: 'Wednesday', label: 'Wednesday' },
  { value: 'Thursday', label: 'Thursday' },
  { value: 'Friday', label: 'Friday' },
  { value: 'Saturday', label: 'Saturday' },
  { value: 'Sunday', label: 'Sunday' }
]

function calculateAge(dobStr: string): number {
  if (!dobStr) return 0
  const birth = new Date(dobStr)
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--
  }
  return age
}

export default function LoanForm() {
  const { displayMoney } = useMoneyDisplay();
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialCustomerId = searchParams.get('customerId') || ''

  const queryClient = useQueryClient()
  const [productType, setProductType] = useState<'Micro Finance' | 'LAP' | 'Monthly Interest'>('Micro Finance')
  const [customerId, setCustomerId] = useState(initialCustomerId)
  const [cycleInfo, setCycleInfo] = useState<{ cycleNumber: number; nextLoanId: string }>({ cycleNumber: 1, nextLoanId: '' })
  const [coApplicantUid, setCoApplicantUid] = useState('')
  const [loanFormError, setLoanFormError] = useState<string | null>(null)

  // Micro Finance Selected Config
  const [mfSelection, setMfSelection] = useState<MicroFinanceProduct>(STANDARD_MICRO_FINANCE_PRODUCTS[2]) // ₹15,000 / 25w / ₹750
  const [mfCenterId, setMfCenterId] = useState('')

  // LAP & Monthly Interest Fields
  const [customAmount, setCustomAmount] = useState('')
  const [lapAnnualInterest, setLapAnnualInterest] = useState('24.0')
  const [customInterest, setCustomInterest] = useState('2.0')
  const [customTenureMonths, setCustomTenureMonths] = useState('12')
  const [lapEmiDate, setLapEmiDate] = useState('5th')
  const [monthlyRepaymentMode, setMonthlyRepaymentMode] = useState<'Monthly Interest' | 'Bullet'>('Monthly Interest')

  // Common Loan Fields
  const [firstDate, setFirstDate] = useState('')
  const [collectionDay, setCollectionDay] = useState('Monday')

  // Field Evidence & Location (URL / Links only - file uploads disabled)
  const [gpsLocation, setGpsLocation] = useState('')
  const [gpsLoading, setGpsLoading] = useState(false)
  const [clientPhotoUrl, setClientPhotoUrl] = useState('')
  const [disbursementPhotoUrl, setDisbursementPhotoUrl] = useState('')
  const [coApplicantPhotoUrl, setCoApplicantPhotoUrl] = useState('')
  const [propertyPhotoUrl, setPropertyPhotoUrl] = useState('')

  // Fetch customers for the dropdown
  const { data: customers, isLoading: loadingCustomers } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const { data,error } = await supabase.from('customers').select('*').eq('status', 'Active')
      if(error)throw error;return data || []
    }
  })

  // Fetch product master from DB
  const { data: dbProducts, isLoading: loadingDbProducts } = useQuery({
    queryKey: ['loan_products'],
    queryFn: async () => {
      const { data,error } = await supabase.from('loan_products').select('*')
      if(error)throw error;return data || []
    }
  })

  // Fetch Centers for Micro Finance loan selection
  const { data: centers, isLoading: loadingCenters } = useQuery({
    queryKey: ['centers'],
    queryFn: async () => {
      const { data,error } = await supabase.from('centers').select('*, branches(name)').order('name')
      if(error)throw error;return data || []
    }
  })

  // Whenever customerId or productType changes, calculate next cycle & product-specific loan ID
  useEffect(() => {
    let active = true
    setCycleInfo(prev => ({...prev, nextLoanId: ""}))

    if (!customerId) {
      generateNextLoanId(1, productType).then(nextId => {
        if (active) setCycleInfo({ cycleNumber: 1, nextLoanId: nextId })
      })
      return () => { active = false }
    }

    getCustomerNextCycle(customerId).then(cycleNum => {
      if (!active) return
      generateNextLoanId(cycleNum, productType).then(nextId => {
        if (!active) return
        setCycleInfo({ cycleNumber: cycleNum, nextLoanId: nextId })
      })
    })

    return () => {
      active = false
    }
  }, [customerId, productType])


  // Geolocation
  const [gpsError,setGpsError]=useState('')
  const handleCaptureGPS = () => {
    setGpsError('')
    if (!navigator.geolocation) {
      setGpsError('Location unavailable. Continue without GPS or try another device.')
      return
    }
    setGpsLoading(true)
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const {latitude,longitude}=coords
      setGpsLocation(`${Math.abs(latitude).toFixed(6)}° ${latitude<0?'S':'N'}, ${Math.abs(longitude).toFixed(6)}° ${longitude<0?'W':'E'}`)
      setGpsLoading(false)
    }, () => {
      setGpsLoading(false)
      setGpsError('Location unavailable. Check your permissions and try again, or continue without GPS.')
    }, {timeout:10000,enableHighAccuracy:true})
  }

  // Derived Financial Calculations
  const principalAmount =
    productType === 'Micro Finance'
      ? mfSelection.amount
      : parseFloat(customAmount) || 0

  // For Micro Finance: tenure is in weeks.
  // For LAP: tenure is in months (e.g. 20 months). We store 20, NOT 20 * 4.33!
  // For Monthly Interest: tenure is in months (e.g. 12 months).
  const tenureWeeks =
    productType === 'Micro Finance'
      ? mfSelection.tenure
      : parseInt(customTenureMonths) || 12

  const emiAmount =
    productType === 'Micro Finance'
      ? mfSelection.ewi
      : productType === 'LAP'
      ? calculateDiminishingEMI(principalAmount, parseFloat(lapAnnualInterest) || 0, parseInt(customTenureMonths) || 12)
      : monthlyRepaymentMode === 'Bullet'
      ? 0
      : Math.round(principalAmount * (parseFloat(customInterest) / 100))

  const processingFee = calculateProcessingFee(
    productType,
    principalAmount,
    cycleInfo.cycleNumber > 1,
    monthlyRepaymentMode
  )

  // Submit Mutation
  const createLoan = useWrite({
    mutationFn: async () => {
      setLoanFormError(null)
      if (!customerId) throw new Error('Please select a customer.')
      if (!principalAmount || principalAmount <= 0) throw new Error('Invalid loan amount.')

      // 1. Client & Nominee Age Checks (Client max 60, Nominee max 65)
      if (selectedCustomerObj?.dob) {
        const clientAge = calculateAge(selectedCustomerObj.dob)
        if (clientAge > 60) {
          throw new Error(`Customer age is ${clientAge} years. Client age must not exceed 60 years at loan entry.`)
        }
      }
      if (selectedCustomerObj?.nominee_dob) {
        const nomineeAge = calculateAge(selectedCustomerObj.nominee_dob)
        if (nomineeAge > 65) {
          throw new Error(`Nominee age is ${nomineeAge} years. Nominee age must not exceed 65 years.`)
        }
      }

      // 2. Co-Applicant Active Loan Validation (1 active loan per Co-Applicant UID across all products)
      if (coApplicantUid.trim()) {
        const { data: existingCoAppLoans } = await supabase
          .from('loans')
          .select('id, loan_id')
          .in('status', ['Active', 'Pending Approval'])
          .eq('co_applicant_uid', coApplicantUid.trim())
          .limit(1)

        if (existingCoAppLoans && existingCoAppLoans.length > 0) {
          throw new Error(
            `Co-Applicant UID "${coApplicantUid}" is already linked to active loan ${existingCoAppLoans[0].loan_id}. A co-applicant UID can be linked to only one active loan.`
          )
        }
      }

      // 2b. Nominee UID Active Loan Validation (1 active loan per Nominee UID)
      if (selectedCustomerObj?.nominee_uid) {
        const { data: nomineeCustomers } = await supabase
          .from('customers')
          .select('id')
          .eq('nominee_uid', selectedCustomerObj.nominee_uid)

        if (nomineeCustomers && nomineeCustomers.length > 0) {
          const nomCustIds = nomineeCustomers.map((c: any) => c.id)
          const { data: activeNomineeLoans } = await supabase
            .from('loans')
            .select('id, loan_id')
            .in('customer_id', nomCustIds)
            .in('status', ['Active', 'Pending Approval'])
            .limit(1)

          if (activeNomineeLoans && activeNomineeLoans.length > 0) {
            throw new Error(
              `Customer's Nominee UID (${selectedCustomerObj.nominee_uid}) already has active loan ${activeNomineeLoans[0].loan_id}. A nominee with an active loan cannot be accepted.`
            )
          }
        }
      }

      if (productType === 'Micro Finance' && !mfCenterId) {
        throw new Error('Please select a Center for Micro Finance loan.')
      }

      // 3. Duplicate Loan Prevention
      const { data: activeLoansForCust } = await supabase
        .from('loans')
        .select('id, loan_id, principal_amount, status, loan_products(type)')
        .eq('customer_id', customerId)
        .eq('status', 'Active')

      if (activeLoansForCust && activeLoansForCust.length > 0) {
        const activeMfi = activeLoansForCust.find((l: any) => l.loan_products?.type === 'Micro Finance')
        if (productType === 'Micro Finance' && activeMfi) {
          throw new Error(
            `Duplicate Loan Warning: Customer already has active Micro Finance loan (${activeMfi.loan_id}). Multiple active Micro Finance loans are restricted per customer.`
          )
        }
      }

      // Find matching loan product or default
      const matchedProduct = dbProducts?.find(p => p.type === productType)
      const productId = matchedProduct?.id || null

      // If Micro Finance center selected, sync center_id on customer as well for center collection sheets
      if (productType === 'Micro Finance' && mfCenterId) {
        await supabase.from('customers').update({ center_id: mfCenterId }).eq('id', customerId)
      }

      const { data, error } = await supabase
        .from('loans')
        .insert({
          loan_id: cycleInfo.nextLoanId,
          customer_id: customerId,
          product_id: productId,
          center_id: productType === 'Micro Finance' ? (mfCenterId || null) : null,
          cycle_number: cycleInfo.cycleNumber,
          principal_amount: principalAmount,
          tenure_weeks: tenureWeeks,
          emi_amount: emiAmount,
          annual_interest_rate: productType === 'LAP' ? (parseFloat(lapAnnualInterest) || 24.0) : null,
          interest_type: productType === 'LAP' ? 'Diminishing' : productType === 'Monthly Interest' ? 'Monthly' : 'Flat',
          first_emi_date: (productType === 'Monthly Interest' && monthlyRepaymentMode === 'Bullet') ? null : (firstDate || null),
          processing_fee: processingFee,
          collection_day: productType === 'Micro Finance' ? collectionDay : null,
          gps_location: gpsLocation || null,
          co_applicant_uid: coApplicantUid.trim() || null,
          client_photo_url: productType === 'Micro Finance' ? (clientPhotoUrl.trim() || null) : null,
          co_applicant_photo_url: (productType === 'LAP' || productType === 'Micro Finance') ? (coApplicantPhotoUrl.trim() || null) : null,
          property_photo_url: productType === 'LAP' ? (propertyPhotoUrl.trim() || null) : null,
          disbursement_photo_url: disbursementPhotoUrl.trim() || null,
          status: 'Pending Approval' // Maker-Checker gate
        })
        .select()
        .single()

      if (error) throw error
      return data
    },
    onSuccess: () => {
      clearChanges();notify("Loan submitted",false);
      queryClient.invalidateQueries({ queryKey: ['loans'] })
      queryClient.invalidateQueries({ queryKey: ['pending-disbursements'] })
      queryClient.invalidateQueries({queryKey:['overview']})
      router.push('/loans')
    },
    onError: (err: any) => {
      setLoanFormError(err.message || 'Failed to submit loan')
    }
  })


  const selectedCustomerObj = customers?.find(c => c.id === customerId)
  const terms = (<section className="bg-indigo-50/50 p-5 rounded-xl border border-indigo-100">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500">Disbursement Amount</span>
              <p className="text-lg font-black text-slate-800">{displayMoney(principalAmount.toLocaleString())}</p>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500">Tenure</span>
              <p className="text-lg font-black text-slate-800">
                {productType === 'Micro Finance' ? `${tenureWeeks} Weeks` : `${customTenureMonths || 12} Months`}
              </p>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500">Installment ({productType === 'Micro Finance' ? 'EWI' : 'EMI'})</span>
              <p className="text-lg font-black text-indigo-700">
                {productType === 'Monthly Interest' && monthlyRepaymentMode === 'Bullet' ? displayMoney(0)+' (Bullet Maturity)' : `${displayMoney(emiAmount.toLocaleString())}`}
              </p>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500">Processing Fee</span>
              <p className="text-lg font-black text-slate-700">
                {processingFee > 0 ? `${displayMoney(processingFee.toLocaleString())} (${productType === 'Micro Finance' ? (cycleInfo.cycleNumber > 1 ? '2.5% Subsequent' : '3% 1st Cycle') : '2.5%'})` : displayMoney(0)+' (0% Excluded)'}
              </p>
            </div>
          </div>
        </section>)
  const bullet = productType === 'Monthly Interest' && monthlyRepaymentMode === 'Bullet'
  if (loadingCustomers || loadingDbProducts || loadingCenters) return <ContentLoader view="form" label="Loading loan options" />

  return <Steps title="New loan" reference={cycleInfo.nextLoanId}
    busy={createLoan.isPending} error={loanFormError} clear={()=>setLoanFormError(null)}
    confirm="Submit for approval" submit={()=>createLoan.mutate()}
    summary={<><div className="submit-summary"><h3>{selectedCustomerObj?.full_name}</h3>
      <p>{productType} · {selectedCustomerObj?.client_id}</p>
      <p>The branch manager will review this loan before disbursement.</p></div>{terms}</>}
    stages={[
      {name:"Customer",validate:()=>selectedCustomerObj?undefined:"Choose a customer or register a new one.",
        review:{"Name":selectedCustomerObj?.full_name,"Customer ID":selectedCustomerObj?.client_id,"Cycle":String(cycleInfo.cycleNumber)},
        body:(<section className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-2">
            <h2 className="text-base font-bold text-slate-800">Select a customer</h2>
            {selectedCustomerObj && (
              <span className="text-xs font-mono font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                Permanent Client ID: {selectedCustomerObj.client_id}
              </span>
            )}
          </div>
          
          <Select
            value={selectedCustomerObj ? { value: selectedCustomerObj.id, label: `${selectedCustomerObj.full_name} (${selectedCustomerObj.client_id}) ${selectedCustomerObj.mobile_number || ''}` } : null}
            options={customers?.map(c => ({
              value: c.id,
              label: `${c.full_name} (${c.client_id}) ${c.mobile_number || ''}`
            })) || []}
            onChange={(opt) => setCustomerId(opt?.value || '')}
            placeholder="Search by name, mobile or customer ID"
            isClearable
            isSearchable
            styles={customSelectStyles}
          />

          {selectedCustomerObj && (
            <div className="mt-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-600 flex flex-wrap gap-3 justify-between items-center">
              <span>Customer: <strong className="text-slate-800">{selectedCustomerObj.full_name}</strong></span>
              <span>Nominee: <strong className="text-slate-800">{selectedCustomerObj.nominee_name || 'N/A'} ({selectedCustomerObj.nominee_relationship || 'Relation'})</strong></span>
              <span>Next Loan Cycle: {cycleInfo.nextLoanId ? <strong className="text-indigo-600">Cycle {cycleInfo.cycleNumber} ({cycleInfo.nextLoanId})</strong> : <SkeletonText label="Calculating cycle" />}</span>
            </div>
          )}
        <Link className="register-customer" href="/customers/new">+ Register new customer</Link>
        </section>)},
      {name:"Loan terms",validate:()=>principalAmount<=0?"Enter a valid principal amount.":productType==="Micro Finance"&&!mfCenterId?"Select a center for this loan.":undefined,
       review:{Product:productType,Principal:displayMoney(principalAmount.toLocaleString("en-IN")),
        Tenure:tenureWeeks+(productType==="Micro Finance"?" weeks":" months"),
        Instalment:bullet?"Bullet repayment":displayMoney(emiAmount.toLocaleString("en-IN")),
        "Processing fee":displayMoney(processingFee.toLocaleString("en-IN")),
        "First due date":bullet?"Not applicable":firstDate,
        ...(productType==="Micro Finance"?{Center:centers?.find(c=>c.id===mfCenterId)?.name,"Collection day":collectionDay}:
        productType==="LAP"?{"Annual rate":lapAnnualInterest+"%","EMI date":lapEmiDate}:{"Monthly rate":customInterest+"%","Repayment":monthlyRepaymentMode})},
       body:<><section className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
          <h2 className="text-base font-bold text-slate-800 mb-4 border-b border-slate-100 pb-2">Loan product</h2>
          
          {/* Product Type Selector */}
          <div className="mb-6">
            <label className="block text-xs font-semibold text-slate-700 mb-2">Loan Product</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { type: 'Micro Finance', label: 'Micro Finance', sub: 'Weekly Fixed EWI' },
                { type: 'LAP', label: 'LAP (Loan Against Property)', sub: 'Monthly EMI / Property Collateral' },
                { type: 'Monthly Interest', label: 'Monthly Interest Loan', sub: 'Bullet / Part-payment support' }
              ].map(item => (
                <label key={item.type} className="cursor-pointer">
                  <input
                    type="radio"
                    name="productType"
                    value={item.type}
                    checked={productType === item.type}
                    onChange={(e) => setProductType(e.target.value as any)}
                    className="peer sr-only"
                  />
                  <div className="p-3 border-2 border-slate-200 rounded-xl hover:border-indigo-300 peer-checked:border-indigo-600 peer-checked:bg-indigo-50/70 transition-all text-center">
                    <p className="font-bold text-sm text-slate-800 peer-checked:text-indigo-800">{item.label}</p>
                    <p className="text-[11px] text-slate-500 peer-checked:text-indigo-600 mt-0.5">{item.sub}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Micro Finance Matrix: 15 Options from SRS */}
          {productType === 'Micro Finance' && (
            <div className="space-y-3">
              <label className="plan">Approved payment plan
                <select value={STANDARD_MICRO_FINANCE_PRODUCTS.indexOf(mfSelection)}
                  onChange={e=>setMfSelection(STANDARD_MICRO_FINANCE_PRODUCTS[Number(e.target.value)])}>
                  {STANDARD_MICRO_FINANCE_PRODUCTS.map((opt,i)=><option key={i} value={i}>
                    {displayMoney(opt.amount.toLocaleString("en-IN"))} · {opt.tenure} weeks · {displayMoney(opt.ewi)} per week
                  </option>)}
                </select>
              </label>
              {/* Micro Finance Center Selection & 2 Photo Links (Client + Co-Applicant) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assigned Center (MF Loan Only) *
                  </label>
                  <Select
                    value={centers?.map((c: any) => ({
                      value: c.id,
                      label: `${c.name} (${c.branches?.name || 'Branch'} • ${c.meeting_day || 'N/A'})`
                    })).find((o: any) => o.value === mfCenterId) || null}
                    options={centers?.map((c: any) => ({
                      value: c.id,
                      label: `${c.name} (${c.branches?.name || 'Branch'} • ${c.meeting_day || 'N/A'})`
                    })) || []}
                    onChange={(opt: any) => setMfCenterId(opt?.value || '')}
                    placeholder="-- Select Center --"
                    isClearable
                    isSearchable
                    styles={customSelectStyles}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    MF Client Photo Link / URL
                  </label>
                  <input
                    type="url"
                    value={clientPhotoUrl}
                    onChange={e => setClientPhotoUrl(e.target.value)}
                    placeholder="https://... (Client photo link)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    MF Co-Applicant Photo Link / URL
                  </label>
                  <input
                    type="url"
                    value={coApplicantPhotoUrl}
                    onChange={e => setCoApplicantPhotoUrl(e.target.value)}
                    placeholder="https://... (Co-applicant photo link)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* LAP Configuration */}
          {productType === 'LAP' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Approved Loan Amount (₹)</label>
                <input
                  type="number"
                  required
                  data-money="" value={customAmount}
                  onChange={e => setCustomAmount(e.target.value)}
                  placeholder="e.g. 500000"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Yearly Interest Rate (% / year) <span className="text-[10px] text-indigo-600 font-mono">(Diminishing)</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={lapAnnualInterest}
                  onChange={e => setLapAnnualInterest(e.target.value)}
                  placeholder="e.g. 24.0"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tenure (Months)</label>
                <input
                  type="number"
                  required
                  value={customTenureMonths}
                  onChange={e => setCustomTenureMonths(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Configured EMI Date</label>
                <Select
                  value={LAP_EMI_DATE_OPTIONS.find(o => o.value === lapEmiDate)}
                  options={LAP_EMI_DATE_OPTIONS}
                  onChange={(opt) => setLapEmiDate(opt?.value || '5th')}
                  styles={customSelectStyles}
                  isSearchable={false}
                />
              </div>

              <div className="sm:col-span-2 md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Co-Applicant UID / Aadhaar Number <span className="text-[10px] text-indigo-600 font-mono">(Can be linked to max 1 active loan)</span>
                </label>
                <input
                  type="text"
                  value={coApplicantUid}
                  onChange={e => setCoApplicantUid(e.target.value)}
                  placeholder="e.g. 1234 5678 9012"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600 font-mono"
                />
              </div>

              <div className="sm:col-span-2 md:col-span-4 text-xs text-slate-500 bg-amber-50 p-2.5 rounded border border-amber-200">
                ⚠️ <strong>LAP Business Rules (Diminishing Interest):</strong> Yearly interest rate entry calculated on diminishing reducing balance. Monthly collection only. Interest starts from disbursement date. Delay beyond 3 days incurs 2% interest on delayed days. Foreclosure charge: 2%. Processing fee: 2.5%.
              </div>

              {/* LAP Evidence: Co-Applicant & Property Photo Links (Uploads Disabled) */}
              <div className="sm:col-span-2 md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Co-Applicant Photo Link / URL</label>
                <input
                  type="url"
                  value={coApplicantPhotoUrl}
                  onChange={e => setCoApplicantPhotoUrl(e.target.value)}
                  placeholder="https://... (Google Drive or cloud photo link)"
                  className="w-full text-xs border border-slate-300 rounded-lg p-2 bg-white outline-none focus:border-indigo-600 font-mono"
                />
                <p className="text-[10px] text-slate-400 mt-1">Uploads disabled. Enter external photo URL or Drive link.</p>
                {coApplicantPhotoUrl.trim() && (
                  <p className="text-[10px] text-emerald-600 mt-0.5 truncate font-medium">✓ Linked: {coApplicantPhotoUrl}</p>
                )}
              </div>

              <div className="sm:col-span-2 md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Property Photo & Title Proof Link / URL</label>
                <input
                  type="url"
                  value={propertyPhotoUrl}
                  onChange={e => setPropertyPhotoUrl(e.target.value)}
                  placeholder="https://... (Drive link for property photo/docs)"
                  className="w-full text-xs border border-slate-300 rounded-lg p-2 bg-white outline-none focus:border-indigo-600 font-mono"
                />
                <p className="text-[10px] text-slate-400 mt-1">Uploads disabled. Enter external document URL or Drive link.</p>
                {propertyPhotoUrl.trim() && (
                  <p className="text-[10px] text-emerald-600 mt-0.5 truncate font-medium">✓ Linked: {propertyPhotoUrl}</p>
                )}
              </div>
            </div>
          )}

          {/* Monthly Interest Configuration */}
          {productType === 'Monthly Interest' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Principal Amount (₹)</label>
                <input
                  type="number"
                  required
                  data-money="" value={customAmount}
                  onChange={e => setCustomAmount(e.target.value)}
                  placeholder="e.g. 200000"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly Interest Rate (%)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={customInterest}
                  onChange={e => setCustomInterest(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Repayment Mode</label>
                <Select
                  value={MONTHLY_REPAYMENT_OPTIONS.find(o => o.value === monthlyRepaymentMode)}
                  options={MONTHLY_REPAYMENT_OPTIONS}
                  onChange={(opt) => setMonthlyRepaymentMode((opt?.value || 'Monthly Interest') as any)}
                  styles={customSelectStyles}
                  isSearchable={false}
                />
              </div>

              <div className="sm:col-span-3 text-xs text-slate-500 bg-purple-50 p-2.5 rounded border border-purple-200">
                ℹ️ <strong>Bullet / Monthly Interest Policy:</strong> No first EMI date or processing fee. Interest generated from disbursement date; interest automatically recalculates on remaining principal upon part-payment.
              </div>
            </div>
          )}

          {/* Schedule & Collection Dates */}
          {(productType !== 'Monthly Interest' || monthlyRepaymentMode !== 'Bullet') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-4 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Expected First Due / EMI Date *</label>
                <input
                  aria-label="First due date" type="date"
                  required
                  value={firstDate}
                  onChange={e => setFirstDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                />
              </div>

              {productType === 'Micro Finance' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Center Collection Meeting Day</label>
                  <Select
                    value={MEETING_DAY_OPTIONS.find(o => o.value === collectionDay)}
                    options={MEETING_DAY_OPTIONS}
                    onChange={(opt) => setCollectionDay(opt?.value || 'Monday')}
                    styles={customSelectStyles}
                    isSearchable={false}
                  />
                </div>
              )}
            </div>
          )}
        </section>{terms}</>},
      {name:"Evidence",validate:()=>gpsLoading?"Wait for the location request to finish.":undefined,
       review:{"Disbursement photo":disbursementPhotoUrl?"Linked":"","Field location":gpsLocation,
       ...(productType==="Micro Finance"?{"Customer photo":clientPhotoUrl?"Linked":""}:{}),
       ...(productType!=="Monthly Interest"?{"Co-applicant photo":coApplicantPhotoUrl?"Linked":""}:{}),
       ...(productType==="LAP"?{"Property photo":propertyPhotoUrl?"Linked":"","Co-applicant ID":coApplicantUid?"Ending in "+coApplicantUid.slice(-4):""}:{})},
       body:(<section className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
          <h2 className="text-base font-bold text-slate-800 mb-4 border-b border-slate-100 pb-2">Photo and location</h2>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Disbursement Photo Link */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Disbursement Photo Link / URL (Customer + Cash/Agent)
              </label>
              <div className="space-y-2">
                <input
                  type="url"
                  value={disbursementPhotoUrl}
                  onChange={e => setDisbursementPhotoUrl(e.target.value)}
                  placeholder="https://... (Google Drive or cloud photo link)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 font-mono"
                />
                <p className="text-[10px] text-slate-500">
                  Use a link to the disbursement photo.
                </p>
                {disbursementPhotoUrl.trim() && (
                  <div className="flex items-center space-x-2.5 p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <img
                      src={disbursementPhotoUrl}
                      alt="Disbursement Proof"
                      className="w-10 h-10 object-cover rounded border border-slate-300 shrink-0"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none'
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold text-emerald-700 block">Disbursement Link Linked</span>
                      <a
                        href={disbursementPhotoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] text-indigo-600 hover:underline truncate block"
                      >
                        {disbursementPhotoUrl}
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* GPS Location Stamp */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Field location (optional)</label>
              <div className="border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center bg-slate-50 min-h-[140px]">
                {gpsLocation ? (
                  <div className="flex flex-col items-center">
                    <div className="h-10 w-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-1.5">
                      <MapPinIcon size={20} />
                    </div>
                    <span className="text-xs font-bold text-slate-800">Disbursement Location Stamped</span>
                    <span className="text-[11px] text-slate-500 font-mono mt-0.5">{gpsLocation}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleCaptureGPS}
                    disabled={gpsLoading}
                    className="flex flex-col items-center text-slate-500 hover:text-indigo-600 transition-colors group disabled:opacity-50"
                  >
                    <div className={`h-10 w-10 rounded-full flex items-center justify-center mb-1.5 ${gpsLoading ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-200 group-hover:bg-indigo-100'}`}>
                      {gpsLoading ? <div className="animate-spin h-4 w-4 border-2 border-indigo-600 border-t-transparent rounded-full" /> : <MapPinIcon size={20} />}
                    </div>
                    <span className="text-xs font-semibold text-slate-700">{gpsLoading ? 'Acquiring GPS...' : 'Acquire Live Location'}</span>
                    <span className="text-[10px] text-slate-400 mt-0.5">Mandatory field verification</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        {gpsError && <p role="status">{gpsError}</p>}</section>)}
    ]}/>
}
