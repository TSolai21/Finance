"use client";

import { clearChanges, useWrite } from "@/components/ui/Feedback";
import { Portrait } from "@/components/ui/Portrait";
import { useState, useEffect } from 'react'
import { Steps } from '@/components/ui/Steps'
import Link from 'next/link'
import { Check, MapPin } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'
import { generateNextClientId } from '@/lib/idGenerator'


const GENDER_OPTIONS = [
  { value: 'Female', label: 'Female' },
  { value: 'Male', label: 'Male' },
  { value: 'Other', label: 'Other' }
]

const SECONDARY_ID_OPTIONS = [
  { value: 'Voter ID', label: 'Voter ID (EPIC)' },
  { value: 'Bank Passbook', label: 'Bank Passbook' },
  { value: 'Ration Card', label: 'Ration Card' },
  { value: 'PAN Card', label: 'PAN Card' },
  { value: 'Driving License', label: 'Driving License' }
]

const NOMINEE_RELATIONSHIP_OPTIONS = [
  { value: 'Husband', label: 'Husband' },
  { value: 'Wife', label: 'Wife' },
  { value: 'Father', label: 'Father' },
  { value: 'Mother', label: 'Mother' },
  { value: 'Son', label: 'Son' },
  { value: 'Daughter', label: 'Daughter' },
  { value: 'Brother', label: 'Brother' },
  { value: 'Other', label: 'Other' }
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

export default function CustomerForm() {

  const queryClient = useQueryClient()
  
  // Permanent Client ID state
  const [clientId, setClientId] = useState<string>('')
  const [formError, setFormError] = useState<string | null>(null)
  
  // Form State
  const [formData, setFormData] = useState({
    fullName: '',
    mobileNumber: '',
    dob: '',
    gender: 'Female',
    address: '',
    kycDocType: 'Aadhaar (UID)',
    kycDocNumber: '',
    secondaryIdType: 'Voter ID',
    secondaryIdNumber: '',
    nomineeName: '',
    nomineeRelationship: 'Husband',
    nomineeDob: '',
    nomineeMobile: '',
    nomineeUid: '',
    nomineeAddress: ''
  })
  
  const [gpsLocation, setGpsLocation] = useState('')
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsError, setGpsError] = useState('')
  const [customerPhotoUrl, setCustomerPhotoUrl] = useState('')
  const [kycDocUrl, setKycDocUrl] = useState('')

  // Fetch sequential Client ID on mount
  useEffect(() => {
    generateNextClientId().then(id => setClientId(id))
  }, [])


  // Real HTML5 GPS Geolocation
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

  // Mutation to insert customer
  const createCustomer = useWrite({
    mutationFn: async (data: typeof formData) => {
      setFormError(null)

      // 1. Client Age Validation (Max 60 years, Min 18 years)
      if (data.dob) {
        const clientAge = calculateAge(data.dob)
        if (clientAge < 18) {
          throw new Error('Client must be at least 18 years old.')
        }
        if (clientAge > 60) {
          throw new Error(`Client age is ${clientAge} years. Client age must not exceed 60 years as per policy.`)
        }
      }

      // 2. Nominee Age Validation (Max 65 years, Min 18 years)
      if (data.nomineeDob) {
        const nomineeAge = calculateAge(data.nomineeDob)
        if (nomineeAge < 18) {
          throw new Error('Nominee must be at least 18 years old.')
        }
        if (nomineeAge > 65) {
          throw new Error(`Nominee age is ${nomineeAge} years. Nominee age must not exceed 65 years as per policy.`)
        }
      }

      // 3. UID / Aadhaar Mandatory & Duplicate Check (1 UID = 1 Permanent Client Number)
      const cleanUid = data.kycDocNumber.replace(/\s/g,"")
      if (!cleanUid) {
        throw new Error('Customer UID / Aadhaar number is mandatory.')
      }

      const { data: duplicateUid } = await supabase
        .from('customers')
        .select('id, client_id, full_name')
        .in('kyc_doc_number', [cleanUid, cleanUid.replace(/(....)(....)(....)/, '$1 $2 $3')])
        .maybeSingle()

      if (duplicateUid) {
        throw new Error(
          `Duplicate UID blocked! UID ending in ${cleanUid.slice(-4)} is already mapped to permanent Client ID ${duplicateUid.client_id} (${duplicateUid.full_name}). Each UID must map to only one permanent Client Number.`
        )
      }

      // 4. Mobile Number Deduplication Check
      const cleanClientMobile = data.mobileNumber.trim().replace(/\D/g, '')
      const cleanNomineeMobile = data.nomineeMobile?.trim().replace(/\D/g, '')

      if (cleanClientMobile.length !== 10) {
        throw new Error('Client mobile number must be exactly 10 digits.')
      }

      // Check if client mobile number is already used by another customer or nominee
      const { data: existingClientMobile } = await supabase
        .from('customers')
        .select('id, client_id, full_name, mobile_number, nominee_mobile')
        .or(`mobile_number.eq.${cleanClientMobile},nominee_mobile.eq.${cleanClientMobile}`)
        .limit(1)

      if (existingClientMobile && existingClientMobile.length > 0) {
        throw new Error(
          `Duplicate Mobile blocked! Mobile number ${cleanClientMobile} is already in use by customer ${existingClientMobile[0].full_name} (${existingClientMobile[0].client_id}). A mobile number cannot be shared across different customers.`
        )
      }

      // Check if nominee mobile number is already used by another customer or nominee (unless it equals this customer's mobile)
      if (cleanNomineeMobile && cleanNomineeMobile !== cleanClientMobile) {
        if (cleanNomineeMobile.length !== 10) {
          throw new Error('Nominee mobile number must be exactly 10 digits.')
        }

        const { data: existingNomineeMobile } = await supabase
          .from('customers')
          .select('id, client_id, full_name, mobile_number, nominee_mobile')
          .or(`mobile_number.eq.${cleanNomineeMobile},nominee_mobile.eq.${cleanNomineeMobile}`)
          .limit(1)

        if (existingNomineeMobile && existingNomineeMobile.length > 0) {
          throw new Error(
            `Duplicate Nominee Mobile blocked! Nominee mobile ${cleanNomineeMobile} is already in use by customer ${existingNomineeMobile[0].full_name} (${existingNomineeMobile[0].client_id}).`
          )
        }
      }

      // 5. Nominee UID Check (1 Nominee UID = Max 1 Active Loan)
      const cleanNomineeUid = data.nomineeUid.replace(/\s/g,"")
      if (cleanNomineeUid) {
        const { data: nomineeCustomers } = await supabase
          .from('customers')
          .select('id, client_id, full_name')
          .in('nominee_uid', [cleanNomineeUid, cleanNomineeUid.replace(/(....)(....)(....)/, '$1 $2 $3')])

        if (nomineeCustomers && nomineeCustomers.length > 0) {
          const custIds = nomineeCustomers.map(c => c.id)
          const { data: activeNomineeLoans } = await supabase
            .from('loans')
            .select('id, loan_id, status')
            .in('customer_id', custIds)
            .in('status', ['Active', 'Pending Approval'])
            .limit(1)

          if (activeNomineeLoans && activeNomineeLoans.length > 0) {
            throw new Error(
              `Nominee UID ending in ${cleanNomineeUid.slice(-4)} is already linked to active loan ${activeNomineeLoans[0].loan_id}. A nominee with an active loan cannot be accepted for another loan.`
            )
          }
        }
      }

      // Client photo & KYC document links (URL inputs directly to prevent database/storage bloat)
      const photoPath = customerPhotoUrl.trim() || null
      const docPath = kycDocUrl.trim() || null

      const { data: result, error } = await supabase
        .from('customers')
        .insert({
          client_id: clientId,
          full_name: data.fullName,
          mobile_number: cleanClientMobile,
          dob: data.dob || null,
          gender: data.gender,
          address: data.address,
          kyc_doc_type: 'Aadhaar (UID)',
          kyc_doc_number: cleanUid,
          secondary_id_type: data.secondaryIdNumber.trim() ? data.secondaryIdType : null,
          secondary_id_number: data.secondaryIdNumber.trim() || null,
          nominee_name: data.nomineeName || null,
          nominee_relationship: data.nomineeRelationship || null,
          nominee_dob: data.nomineeDob || null,
          nominee_mobile: cleanNomineeMobile || null,
          nominee_uid: cleanNomineeUid || null,
          nominee_address: data.nomineeAddress || null,
          center_id: null,
          photo_url: photoPath,
          kyc_doc_url: docPath,
          gps_location: gpsLocation || null,
          status: 'Active'
        })
        .select()
        .single()
        
      if (error) throw error
      return result
    },
    onSuccess: () => {
      clearChanges();
      queryClient.invalidateQueries({ queryKey: ['customers'] })

    },
    onError: (error: any) => {

      setFormError(error.message || 'Database error while saving customer.')
    }
  })

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const d=formData
  const mask=(uid:string)=>uid.trim() ? "•••• •••• "+uid.replace(/\s/g,"").slice(-4) : ""
  function field(name:keyof typeof formData,label:string,type="text",optional=false) {
    const uid=name==="kycDocNumber" || name==="nomineeUid"
    return <label>{label}{optional?" (optional)":""}
      <input name={name} type={type} value={d[name]} onChange={handleChange} required={!optional}
        inputMode={uid||type==="tel"?"numeric":undefined}
        maxLength={type==="tel"?10:uid?14:undefined}
        pattern={type==="tel"?"[0-9]{10}":uid?"[0-9]{4} ?[0-9]{4} ?[0-9]{4}":undefined}
        title={uid?"Enter 12 digits":type==="tel"?"Enter 10 digits":undefined}
        placeholder={uid?"12 digits":type==="tel"?"10 digits":undefined}/>
    </label>
  }
  function select(name:keyof typeof formData,label:string,options:typeof GENDER_OPTIONS) {
    return <label>{label}<select name={name} value={d[name]} onChange={handleChange}>
      {options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
    </select></label>
  }
  if(createCustomer.isSuccess && createCustomer.data?.id) return (
    <div className="wizard finished">
      <Check size={36}/><h1>Customer registered</h1>
      <p>{d.fullName} · {createCustomer.data.client_id}</p>
      <Link href={"/loans/new?customerId="+encodeURIComponent(createCustomer.data.id)}>New loan for this customer</Link>
      <Link href="/customers">Customers</Link>
    </div>
  )
  return <Steps title="New customer" reference={clientId}
    clear={()=>setFormError(null)} error={formError} busy={createCustomer.isPending}
    confirm="Submit customer" submit={()=>createCustomer.mutate(d)}
    stages={[
      {name:"Personal details",body:<>
        <h3>Customer</h3><div className="field-pair">
          {field("fullName","Full name")}{field("mobileNumber","Mobile number","tel")}
          {field("dob","Date of birth","date")}{select("gender","Gender",GENDER_OPTIONS)}
        </div>
        <h3>Nominee</h3><div className="field-pair">
          {field("nomineeName","Nominee name")}{select("nomineeRelationship","Relationship",NOMINEE_RELATIONSHIP_OPTIONS)}
          {field("nomineeDob","Nominee date of birth","date")}{field("nomineeMobile","Nominee mobile","tel",true)}
        </div>
      </>,validate:()=>{
        if(!d.fullName.trim()||!d.nomineeName.trim()) return "Enter both names."
        if(calculateAge(d.dob)<18 || calculateAge(d.dob)>60) return "The customer must be 18 to 60 years old."
        if(calculateAge(d.nomineeDob)<18 || calculateAge(d.nomineeDob)>65) return "The nominee must be 18 to 65 years old."
      },review:{"Name":d.fullName,"Mobile":d.mobileNumber,"Date of birth":d.dob,Gender:d.gender,Nominee:d.nomineeName,Relationship:d.nomineeRelationship,"Nominee date of birth":d.nomineeDob,"Nominee mobile":d.nomineeMobile}},
      {name:"KYC",body:<>
        <h3>Identity documents</h3><div className="field-pair">
          {field("kycDocNumber","Customer Aadhaar")}{field("nomineeUid","Nominee Aadhaar")}
          {select("secondaryIdType","Secondary ID type",SECONDARY_ID_OPTIONS)}{field("secondaryIdNumber","Secondary ID number","text",true)}
        </div>
        <h3>Supporting links</h3><div className="field-pair">
          <label>Customer photo (optional)<input type="url" placeholder="https://" value={customerPhotoUrl} onChange={e=>setCustomerPhotoUrl(e.target.value)}/></label>
          <label>KYC document (optional)<input type="url" placeholder="https://" value={kycDocUrl} onChange={e=>setKycDocUrl(e.target.value)}/></label>
        </div>
        {customerPhotoUrl && <Portrait size={64} person={{full_name:d.fullName,photo_url:customerPhotoUrl}}/>}
      </>,review:{"Customer Aadhaar":mask(d.kycDocNumber),"Nominee Aadhaar":mask(d.nomineeUid),"Secondary ID":d.secondaryIdNumber?d.secondaryIdType+" · "+mask(d.secondaryIdNumber):"","Customer photo":customerPhotoUrl?"Linked":"","KYC document":kycDocUrl?"Linked":""}},
      {name:"Address",body:<>
        <label>Residential address<textarea name="address" required rows={3} value={d.address} onChange={handleChange} placeholder="Street, area, city and PIN code"/></label>
        <label>Nominee address (optional)<textarea name="nomineeAddress" rows={2} value={d.nomineeAddress} onChange={handleChange} placeholder="Leave blank if the same as the customer"/></label>
        <button type="button" className="geo" disabled={gpsLoading} onClick={handleCaptureGPS}><MapPin size={17}/>{gpsLoading?"Getting location…":gpsLocation||"Capture GPS location (optional)"}</button>
        {gpsError&&<p role="status">{gpsError}</p>}
      </>,validate:()=>gpsLoading?"Wait for the location request to finish.":!d.address.trim()?"Enter a residential address.":undefined,
      review:{"Residential address":d.address,"Nominee address":d.nomineeAddress||"Same as customer",GPS:gpsLocation}}
    ]}
    summary={<div className="submit-summary"><h3>{d.fullName}</h3><p>{d.mobileNumber} · Aadhaar {mask(d.kycDocNumber)}</p><p>Submit to create the customer record. You can start a loan after registration.</p></div>}/>
}
