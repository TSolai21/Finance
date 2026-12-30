"use client";

import Link from "next/link";
import { Building, Users, ShieldCheck, Activity, ChevronRight, FileSpreadsheet } from "lucide-react";

const groups = [
  { title: "Organization", items: [
    { icon: Building, label: "Branches & centers", path: "branches", text: "Manage locations, centers and meeting days." },
    { icon: Users, label: "Staff & roles", path: "users", text: "Assign staff, change roles and manage access." },
  ]},
  { title: "Security & data", items: [
    { icon: ShieldCheck, label: "Security", path: "security", text: "Change your password and review account security." },
    { icon: Activity, label: "Activity log", path: "activity", text: "See who made changes and when." },
    { icon: FileSpreadsheet, label: "Backup & export", path: "backup", text: "Download records as an Excel workbook." },
  ]}
];

export default function Settings() {
  return (
    <div className="preferences">
      <h1>Settings</h1>
      <div>{groups.map(group => (
        <section key={group.title}>
          <h2>{group.title}</h2>
          {group.items.map(({icon: Icon, label, path, text}) => (
            <Link key={path} href={"/settings/"+path}>
              <span><Icon size={20} /></span>
              <div><strong>{label}</strong><p>{text}</p></div>
              <ChevronRight size={17} />
            </Link>
          ))}
        </section>
      ))}</div>
      <p>Product configuration and WhatsApp integration are coming soon.</p>
    </div>
  );
}
