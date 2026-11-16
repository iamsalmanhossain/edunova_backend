# 🚀 Edunova IMS - Complete API Routes Documentation

**Base API URL:** `https://your-domain.onrender.com/api/v1` (বা লোকালহোস্টে `http://localhost:5000/api/v1`)

---

## 📌 সূচিপত্র (Table of Contents)
1. [Common & Public Routes (সবার জন্য উন্মুক্ত ও সাধারণ রুট)](#১-common--public-routes)
2. [Authentication Routes (রেজিস্ট্রেশন, লগইন ও পাসওয়ার্ড)](#২-authentication-routes)
3. [User Self Profile Routes (নিজস্ব প্রোফাইল - Student, Teacher, Admin)](#৩-user-self-profile-routes)
4. [Teacher Portal Routes (শুধুমাত্র শিক্ষকদের জন্য)](#৪-teacher-portal-routes)
5. [Student Portal Routes (শুধুমাত্র শিক্ষার্থীদের জন্য)](#৫-student-portal-routes)
6. [Admin Portal Routes (অ্যাডমিন ও সুপার অ্যাডমিন)](#৬-admin-portal-routes)
7. [Academic Master Data Routes (ইনস্টিটিউট, ডিপার্টমেন্ট ও কারিকুলাম)](#৭-academic-master-data-routes)
8. [File Uploader Routes (Cloudinary ও ফাইল আপলোড)](#৮-file-uploader-routes)
9. [Automated Database Backup & Audit Management Routes (ডাটাবেস ব্যাকআপ ও অডিট)](#৯-automated-database-backup--audit-management-routes)
10. [Institute About & Markdown Management Routes (ইনস্টিটিউট পরিচিতি ও মার্কডাউন আপলোড)](#১০-institute-about--markdown-management-routes)
11. [Campus Management Routes (Campus Facilities, Photo Gallery ও Campus Life)](#১১-campus-management-routes)

---

## ১. Common & Public Routes
যেসব রুট কোনো টোকেন ছাড়াই যে কেউ দেখতে বা অ্যাক্সেস করতে পারে (পাবলিক ডেটা ও হেলথ চেক)।

| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `GET` | `/` | Public | সার্ভার হেলথ চেক / রুট পিং (`Hello World!`) |
| `GET` | `/institutes` | Public | সমস্ত ইনস্টিটিউটের তালিকা দেখা (নাম, কোড, ঠিকানা) |
| `GET` | `/institutes/:id` | Public | নির্দিষ্ট কোনো ইনস্টিটিউটের বিস্তারিত প্রোফাইল দেখা |
| `GET` | `/departments` | Public | সমস্ত ডিপার্টমেন্টের তালিকা দেখা (`?instituteId=UUID` ফিল্টারসহ) |
| `GET` | `/departments/:id`| Public | নির্দিষ্ট ডিপার্টমেন্টের বিস্তারিত তথ্য |
| `GET` | `/subjects` | Public | সেমিস্টার বা ডিপার্টমেন্ট অনুযায়ী সাবজেক্টের তালিকা |
| `GET` | `/subjects/:id` | Public | নির্দিষ্ট কোনো সাবজেক্টের বিস্তারিত তথ্য |

---

## ২. Authentication Routes
লগইন, রেজিস্ট্রেশন, ওটিপি ভেরিফিকেশন এবং সেশন ম্যানেজমেন্ট।

| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `POST` | `/auth/login` | Public | সাধারণ ব্যবহারকারী (Student ও Teacher) লগইন |
| `POST` | `/auth/administrator/login` | Public | অ্যাডমিনদের জন্য ডেডিকেটেড সুরক্ষিত লগইন পোর্টাল |
| `POST` | `/auth/register/student` | Public | নতুন শিক্ষার্থীর ফ্রেশ অ্যাকাউন্ট রেজিস্ট্রেশন |
| `POST` | `/auth/claim-account` | Public | শিক্ষকের প্রি-এনরোল করা স্টুডেন্টদের রোল দিয়ে অ্যাকাউন্ট ক্লেইম |
| `POST` | `/auth/register/teacher` | Public | নতুন শিক্ষকের রেজিস্ট্রেশন (অ্যাডমিন অনুমোদনের অপেক্ষায় থাকবে) |
| `POST` | `/auth/verify-email` | Public | ইমেইলে যাওয়া ৬ ডিজিটের ওটিপি (OTP) ভেরিফিকেশন |
| `POST` | `/auth/resend-email-otp`| Public | ওটিপি কোড পুনরায় ইমেইলে পাঠানোর রিকোয়েস্ট |
| `POST` | `/auth/refresh` | Public | রিফ্রেশ টোকেন পাঠিয়ে নতুন অ্যাক্সেস টোকেন নেওয়া |
| `POST` | `/auth/forgot-password`| Public | পাসওয়ার্ড ভুলে গেলে ওটিপি কোড পাঠানোর রিকোয়েস্ট |
| `POST` | `/auth/reset-password` | Public | ওটিপি ভেরিফাই করে নতুন পাসওয়ার্ড সেট করা |
| `POST` | `/auth/logout` | Authenticated | বর্তমান ডিভাইস/সেশন থেকে লগআউট করা |
| `POST` | `/auth/logout-all` | Authenticated | ইউজারের লগইন থাকা সমস্ত ডিভাইস থেকে এক ক্লিকে লগআউট |
| `GET` | `/auth/sessions` | Authenticated | ব্যবহারকারীর সক্রিয় সেশন ও ডিভাইস লিস্ট দেখা |
| `DELETE`| `/auth/sessions/:sessionId` | Authenticated | নির্দিষ্ট কোনো দূরবর্তী ডিভাইস সেশন রিভোক বা বন্ধ করা |

---

## ৩. User Self Profile Routes
লগইন থাকা যেকোনো ইউজার (Student, Teacher, Admin) তার নিজের প্রোফাইল দেখার ও তথ্য আপডেট করার রুট।

| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `GET` | `/dashboard/users/profile` | Logged In User | নিজের সম্পূর্ণ প্রোফাইল তথ্য দেখা |
| `PATCH`| `/dashboard/users/profile` | Logged In User | নিজের নাম, ফোন ও প্রোফাইল ছবি আপডেট করা |

---

## ৪. Teacher Portal Routes
শুধুমাত্র অনুমোদিত শিক্ষকদের (`TEACHER` with `approvalStatus: APPROVED`) জন্য সংরক্ষিত।

### ক. ড্যাশবোর্ড ও ছাত্র তালিকা
| Method | Endpoint | বিবরণ |
| :---: | :--- | :--- |
| `GET` | `/dashboard/teacher/overview` | শিক্ষকের ড্যাশবোর্ড ওভারভিউ মেট্রিক্স (মোট ছাত্র, শিফট ও ডিপার্টমেন্ট) |
| `GET` | `/dashboard/teacher/students` | শিক্ষকের আওতাধীন ক্লাসের ছাত্রদের তালিকা (`?semester=X&search=roll`) |

### খ. উপস্থিতি (Attendance) ব্যবস্থাপনা
| Method | Endpoint | বিবরণ |
| :---: | :--- | :--- |
| `POST` | `/dashboard/teacher/attendance/students/pre-enroll` | ছাত্র অ্যাকাউন্ট খোলার আগেই শিক্ষক নিজে রোল দিয়ে ছাত্র ডাটাবেসে যুক্ত করা |
| `GET` | `/dashboard/teacher/attendance/students` | সেমিস্টার ও বিষয়ভিত্তিক হাজিরা নেওয়ার জন্য প্রস্তুত ছাত্র তালিকা লোড |
| `POST` | `/dashboard/teacher/attendance/sessions` | প্রতিদিনের ক্লাসের হাজিরা (PRESENT / ABSENT) সাবমিট করা |
| `GET` | `/dashboard/teacher/attendance/sessions` | অতীতের সকল হাজিরার হিস্ট্রি/লিস্ট দেখা |
| `GET` | `/dashboard/teacher/attendance/sessions/:sessionId` | নির্দিষ্ট কোনো দিনের হাজিরার বিস্তারিত শিট দেখা |
| `GET` | `/dashboard/teacher/attendance/stats` | ক্লাসের মোট হাজিরা পার্সেন্টেজ ও পরিসংখ্যান মেট্রিক্স |

### গ. পরীক্ষা ও রেজাল্ট (Marks & Results) ব্যবস্থাপনা
| Method | Endpoint | বিবরণ |
| :---: | :--- | :--- |
| `POST` | `/dashboard/teacher/results` | **এক শটেই রেজাল্ট এন্ট্রি:** পরীক্ষার নাম, মোট নম্বর ও ছাত্রদের নম্বর (রোল বা আইডি দিয়ে) সেভ/পাবলিশ |
| `POST` | `/dashboard/teacher/results/paste-json` | **JSON Copy-Paste রেজাল্ট ইমপোর্ট:** টেক্সট বা অবজেক্ট পেস্ট করে সরাসরি ডাটাবেসে সেভ/পাবলিশ করা |
| `POST` | `/dashboard/teacher/results/bulk` | **JSON বাল্ক সাবমিট:** এক রিকোয়েস্টে একাধিক পরীক্ষার রেজাল্ট একসাথে দেওয়া |
| `POST` | `/dashboard/teacher/results/import-excel` | **Excel / CSV আপলোড:** স্প্রেডশিট থেকে স্বয়ংক্রিয়ভাবে পুরো ক্লাসের রেজাল্ট তোলা |
| `GET` | `/dashboard/teacher/results/subjects` | সেমিস্টার সিলেক্ট করে শিক্ষকের নিজস্ব ডিপার্টমেন্টের সাবজেক্ট লিস্ট ফিল্টার করা |
| `GET` | `/dashboard/teacher/results/students` | সেমিস্টার ও সেশন সিলেক্ট করে মার্কস দেওয়ার জন্য স্টুডেন্টদের তালিকা ও রোল নাম্বার পাওয়া |
| `GET` | `/dashboard/teacher/results/guide` | **রেজাল্ট গাইড ও ফরম্যাট ডক:** রেজাল্টের সকল ফরম্যাট, স্কিমা, রুলস ও অ্যাডমিন নির্দেশিকা দেখা |
| `GET` | `/dashboard/teacher/results` | শিক্ষকের নেওয়া সকল পরীক্ষার রেজাল্ট কার্ডস ও তালিকা |
| `GET` | `/dashboard/teacher/results/:id` | নির্দিষ্ট কোনো পরীক্ষার পুরো ক্লাসের পূর্ণাঙ্গ রেজাল্ট শিট টেবিল |
| `PATCH`| `/dashboard/teacher/results/:id/publish` | রেজাল্ট স্টুডেন্টদের জন্য লাইভ (`PUBLISHED`) বা ড্রাফট (`DRAFT`) করা |
| `PATCH`| `/dashboard/teacher/results/:id/students/:studentId` | কোনো নির্দিষ্ট ছাত্রের নম্বর আপডেট বা রি-চেক করা |
| `DELETE`| `/dashboard/teacher/results/:id`| কোনো ভুল পরীক্ষার রেজাল্ট মুছে ফেলা (Soft Delete) |
| `GET` | `/dashboard/teacher/results/:id/pdf` | সম্পূর্ণ ক্লাসের রেজাল্ট শিট **PDF ভিউ বা ডাউনলোড** করা |
| `GET` | `/dashboard/teacher/results/:id/excel`| সম্পূর্ণ ক্লাসের রেজাল্ট শিট **Excel (.xlsx) ডাউনলোড** করা |
| `GET` | `/dashboard/teacher/results/:id/students/:studentId/pdf` | কোনো একক ছাত্রের অফিসিয়াল মার্কশিট PDF ডাউনলোড |
| `GET` | `/dashboard/teacher/results/:id/template` | নম্বর তোলার জন্য এক্সেল বা সিএসভি স্যাম্পল টেমপ্লেট ডাউনলোড |

---

## ৫. Student Portal Routes
শুধুমাত্র লগইন থাকা শিক্ষার্থীদের (`STUDENT`) জন্য সংরক্ষিত।

| Method | Endpoint | বিবরণ |
| :---: | :--- | :--- |
| `GET` | `/dashboard/student/overview` | শিক্ষার্থীর নিজস্ব ড্যাশবোর্ড ওভারভিউ ও ক্লাসের তথ্য |
| `GET` | `/dashboard/student/attendance/my-stats` | নিজের মোট হাজিরা ও উপস্থিতির হার (Attendance Percentage) |
| `GET` | `/dashboard/student/attendance/my-history`| নিজের প্রতিদিনের হাজিরার বিস্তারিত ইতিহাস |
| `GET` | `/dashboard/student/results` | নিজের প্রকাশিত সকল পরীক্ষার রেজাল্ট, বিষয়ভিত্তিক গ্রেড ও জিপিএ |
| `GET` | `/dashboard/student/results/:examId` | নির্দিষ্ট কোনো বিষয়ের রেজাল্ট ও প্রাপ্ত নম্বরের বিস্তারিত বিবরণ |
| `GET` | `/dashboard/student/results/:examId/pdf` | নিজের রেজাল্ট শিট বা একাডেমিক ট্রান্সক্রিপ্ট **PDF ভিউ ও ডাউনলোড** |

---

## ৬. Admin Portal Routes
ইনস্টিটিউট অ্যাডমিন (`ADMIN`) এবং সুপার অ্যাডমিনদের (`SUPER_ADMIN`) জন্য সংরক্ষিত।

### ক. অ্যাডমিন ওভারভিউ ও টিচার ম্যানেজমেন্ট
| Method | Endpoint | বিবরণ |
| :---: | :--- | :--- |
| `GET` | `/dashboard/admin/overview` | ইনস্টিটিউটের মোট শিক্ষক, ছাত্র ও কার্যক্রমের পরিসংখ্যান মেট্রিক্স |
| `GET` | `/dashboard/admin/teachers` | ইনস্টিটিউটের সকল শিক্ষকের তালিকা (ডিপার্টমেন্ট ও স্ট্যাটাস ফিল্টারসহ) |
| `GET` | `/dashboard/admin/teachers/pending` | নতুন রেজিস্ট্রেশন করা শিক্ষকদের তালিকা (অনুমোদনের অপেক্ষায় থাকা) |
| `PATCH`| `/dashboard/admin/teachers/:teacherId/approve` | নতুন শিক্ষককে অনুমোদন (`APPROVED`) দেওয়া |
| `PATCH`| `/dashboard/admin/teachers/:teacherId/reject` | শিক্ষকের রেজিস্ট্রেশন আবেদন বাতিল (`REJECTED`) করা |
| `GET` | `/dashboard/admin/teachers/:id` | নির্দিষ্ট কোনো শিক্ষকের পূর্ণাঙ্গ প্রোফাইল দেখা |
| `PATCH`| `/dashboard/admin/teachers/:id` | নির্দিষ্ট কোনো শিক্ষকের পদবি বা তথ্য আপডেট করা |
| `PATCH`| `/dashboard/admin/users/:userId/status` | যেকোনো ইউজারকে সাময়িক বরখাস্ত (`SUSPENDED`) বা সক্রিয় (`ACTIVE`) করা |
| `GET` | `/dashboard/admin/audit-logs` | সিস্টেমে ঘটে যাওয়া সকল সিকিউরিটি ও কার্যক্রমের অডিট লগ দেখা |
| `GET` | `/dashboard/admin/result-guide` | রেজাল্ট সাবমিশন গাইড ও নিয়মকানুন দেখা |
| `POST`| `/dashboard/admin/result-guide` | শিক্ষকদের রেজাল্ট সাবমিট করার নির্দেশনা ও রুলস তৈরি/আপডেট করা |
| `PATCH`| `/dashboard/admin/result-guide`| শিক্ষকদের রেজাল্ট সাবমিট করার নিয়মাবলী বা স্যাম্পল ডাটা পরিমার্জন করা |

### খ. স্টুডেন্ট ম্যানেজমেন্ট
| Method | Endpoint | বিবরণ |
| :---: | :--- | :--- |
| `GET` | `/dashboard/admin/students` | ইনস্টিটিউটের সকল শিক্ষার্থীর তালিকা (সেমিস্টার, ডিপার্টমেন্ট ফিল্টারসহ) |
| `GET` | `/dashboard/admin/students/:id` | নির্দিষ্ট কোনো শিক্ষার্থীর পূর্ণাঙ্গ প্রোফাইল দেখা |
| `PATCH`| `/dashboard/admin/students/:id` | শিক্ষার্থীর তথ্য, সেমিস্টার বা রোল নম্বর আপডেট করা |

### গ. অ্যাডমিন বুটস্ট্র্যাপ
| Method | Endpoint | বিবরণ |
| :---: | :--- | :--- |
| `POST` | `/admin/bootstrap` | প্রাথমিক সুপার অ্যাডমিন অ্যাকাউন্ট সিড বা রিকভারি ইউটিলিটি |

---

## ৭. Academic Master Data Routes
ইনস্টিটিউট, ডিপার্টমেন্ট ও কারিকুলাম তৈরির অ্যাডমিন ম্যানেজমেন্ট রুট।

| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `POST` | `/institutes` | Super Admin | নতুন পলিটেকনিক বা শিক্ষা প্রতিষ্ঠান তৈরি করা |
| `PATCH`| `/institutes/:id` | Super Admin | শিক্ষা প্রতিষ্ঠানের নাম বা তথ্য আপডেট করা |
| `DELETE`| `/institutes/:id`| Super Admin | শিক্ষা প্রতিষ্ঠান ডিলিট (Soft Delete) করা |
| `POST` | `/institutes/:id/restore` | Super Admin | মুছে ফেলা প্রতিষ্ঠান পুনরুদ্ধার করা |
| `POST` | `/departments` | Super Admin | গ্লোবাল মাস্টার ডিপার্টমেন্ট (যেমন: CST, Civil) তৈরি করা |
| `PATCH`| `/departments/:id` | Super Admin | ডিপার্টমেন্টের নাম বা কোড আপডেট করা |
| `DELETE`| `/departments/:id`| Super Admin | ডিপার্টমেন্ট মুছে ফেলা |
| `POST` | `/departments/institutes/:instituteId/assign` | Admin | কোনো নির্দিষ্ট প্রতিষ্ঠানে ডিপার্টমেন্ট অফার/যুক্ত করা |
| `DELETE`| `/departments/institutes/:instituteId/remove/:departmentId` | Admin | প্রতিষ্ঠান থেকে ডিপার্টমেন্ট সরানো |
| `POST` | `/subjects` | Admin | নতুন সেমিস্টার সাবজেক্ট তৈরি করা |
| `PATCH`| `/subjects/:id` | Admin | সাবজেক্টের নাম, ক্রেডিট বা কোড পরিবর্তন করা |
| `DELETE`| `/subjects/:id` | Admin | সাবজেক্ট মুছে ফেলা |

---

## ৮. File Uploader Routes
ছবি, ডকুমেন্ট এবং মিডিয়া আপলোডের রুট।

| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `GET` | `/uploader/signature` | Authenticated | **Cloudinary Direct Upload Signature:** সার্ভার র‍্যাম খরচ না করে ফ্রন্টএন্ড থেকে ক্লাউডিনারিতে সরাসরি আপলোড করার নিরাপদ সিগনেচার |
| `POST` | `/uploader/upload` | Authenticated | সার্ভারের মাধ্যমে সাধারণ ফাইল বা ইমেজ আপলোড করা |

---

## ৯. Automated Database Backup & Audit Management Routes
ডাটাবেস ব্যাকআপ অটোমেশন, গুগল ড্রাইভ ইন্টিগ্রেশন, AES-256 এনক্রিপশন এবং অডিট লগ লাইফসাইকেল।

| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `GET` | `/backups` | Super Admin | ব্যাকআপ হিস্ট্রি দেখা (পেজিনেশন, স্ট্যাটাস ফিল্টারিং) |
| `GET` | `/backups/:id` | Super Admin | নির্দিষ্ট ব্যাকআপের বিস্তারিত মেটাডাটা দেখা |
| `POST` | `/backups` | Super Admin | **ম্যানুয়াল ব্যাকআপ ট্রিগার:** ইনস্ট্যান্ট ব্যাকআপ তৈরি, AES-256 এনক্রিপ্ট করে Google Drive এ আপলোড (Strict Rate Limited: ২ বার / ৫ মিনিট) |
| `PATCH`| `/backups/:id` | Super Admin | ব্যাকআপ মেটাডাটা বা অ্যাডমিন নোট আপডেট করা |
| `DELETE`| `/backups/:id`| Super Admin | গুগল ড্রাইভ ও ডাটাবেস উভয় স্থান থেকেই ব্যাকআপ ফাইল স্থায়ীভাবে ডিলিট করা |
| `POST` | `/backups/:id/verify` | Super Admin | গুগল ড্রাইভ থেকে স্ট্রিম ডাউনলোড করে AES-256-GCM অথেনটিকেশন ট্যাগ ও ইন্টিগ্রিটি ভেরিফাই করা |
| `GET` | `/backups/google-drive/test` | Super Admin | গুগল ড্রাইভ সার্ভিস অ্যাকাউন্ট ও টার্গেট ফোল্ডার কানেকশন টেস্ট |

---

## ১০. Institute About & Markdown Management Routes
ইনস্টিটিউটের পরিচিতি, মিশন, ভিশন, গ্যালারি ইমেজ এবং `README.md` ফাইল আপলোডের পূর্ণাঙ্গ ম্যানেজমেন্ট রুট।

| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `GET` | `/about` | Public | **পাবলিক About পেজ ডেটা:** মূল প্রতিষ্ঠানের প্রধান পরিচিতি, মিশন, ভিশন, গ্যালারি ইমেজ ও পূর্ণাঙ্গ মার্কডাউন কন্টেন্ট পাওয়া (`?slug=main` ও `?instituteId=UUID` ফিল্টারসহ) |
| `GET` | `/about/all` | Public | সমস্ত প্রকাশিত About সেকশনের তালিকা দেখা |
| `GET` | `/about/admin/all` | Admin | ড্রাফট ও সফট-ডিলিটসহ সকল About সেকশন দেখা |
| `GET` | `/about/:id` | Public | নির্দিষ্ট About রেকর্ডের বিস্তারিত তথ্য |
| `POST` | `/about` | Admin | **নতুন About তৈরি:** মাল্টিপার্ট ফর্মে সরাসরি `README.md` ফাইল আপলোড, ব্যানার ইমেজ, গ্যালারি ইমেজ ও টেক্সট কন্টেন্ট যুক্ত করা |
| `PATCH`| `/about/:id` | Admin | **About আপডেট:** কন্টেন্ট এডিট, নতুন `README.md` বা নতুন ছবি আপলোড করে প্রতিস্থাপন করা |
| `DELETE`| `/about/:id`| Admin | About সেকশন সফট-ডিলিট করা |
| `POST` | `/about/:id/restore` | Admin | সফট-ডিলিট করা About সেকশন পুনরুদ্ধার করা |
| `POST` | `/about/upload-readme` | Admin | **README.md প্রিভিউ টুল:** সেভ করার পূর্বে যে কোনো `.md` ফাইল আপলোড করে তাৎক্ষণিক মার্কডাউন টেক্সট এক্সট্রাক্ট ও প্রিভিউ করা |

---

## ১১. Campus Management Routes
ক্যাম্পাসের সুযোগ-সুবিধা (Facilities), ফটো গ্যালারি অ্যালবাম (Photo Gallery) এবং সহ-শিক্ষা ও ক্যাম্পাস লাইফ (Campus Life) এর জন্য তৈরি করা এন্টারপ্রাইজ-গ্রেড এন্ডপয়েন্ট।

### ক. Campus Facilities (`/campus/facilities`)
| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `GET` | `/campus/facilities` | Public | **পাবলিক তালিকা:** ক্যাম্পাসের সকল ল্যাব, ওয়ার্কশপ, লাইব্রেরি ও সুবিধার তালিকা (`?category=LABORATORY`, `?search=keyword` ফিল্টারসহ) |
| `GET` | `/campus/facilities/admin/all` | Admin | ড্রাফট ও সফট-ডিলিটসহ সকল ফ্যাসিলিটির তালিকা দেখা |
| `GET` | `/campus/facilities/:id` | Public | আইডি বা স্লাগ (`:id` or `:slug`) দিয়ে নির্দিষ্ট কোনো ফ্যাসিলিটির বিস্তারিত দেখা |
| `POST` | `/campus/facilities` | Admin | **নতুন সুবিধা যুক্ত করা:** ইমেজ ফাইল আপলোড (`image` ফিল্ডে) সহ ল্যাব/সুবিধার বিবরণ, ফিচারসমূহ ও ক্যাটাগরি তৈরি |
| `PATCH`| `/campus/facilities/:id` | Admin | ফ্যাসিলিটির বিবরণ, ক্যাটাগরি বা নতুন ছবি আপডেট করা |
| `DELETE`| `/campus/facilities/:id` | Admin | কোনো সুবিধা সফট-ডিলিট করা |
| `POST` | `/campus/facilities/:id/restore` | Admin | সফট-ডিলিট করা সুবিধা পুনরুদ্ধার করা |

### খ. Photo Gallery Albums & Image Management (`/campus/gallery`)
অ্যালবাম ভিত্তিক ফটো গ্যালারি আর্কিটেকচার। প্রতিটি অ্যালবামে একটি শিরোনাম (`title`), কভার ছবি (`coverImage`), এবং তার অধীনে অগণিত ছবি (`images: [{ id, url, caption, order }]`) থাকতে পারে। অ্যাডমিন যেকোনো সময় বিদ্যমান অ্যালবামে নতুন ছবি যুক্ত বা একক কোনো ছবি ডিলিট করতে পারেন।

| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `GET` | `/campus/gallery` | Public | **পাবলিক অ্যালবাম লিস্ট:** প্রকাশিত সকল ফটো গ্যালারি অ্যালবাম ও প্রতিটি অ্যালবামের কভার ইমেজ ও ছবির সংখ্যা দেখা |
| `GET` | `/campus/gallery/admin/all` | Admin | ড্রাফটসহ সকল অ্যালবাম দেখা |
| `GET` | `/campus/gallery/:id` | Public | **অ্যালবামের পূর্ণাঙ্গ ছবি ভিউ:** নির্দিষ্ট অ্যালবামের আইডি দিয়ে তার আওতাধীন সকল ছবি, ক্যাপশন ও মেটাডাটা দেখা |
| `POST` | `/campus/gallery` | Admin | **নতুন ফটো অ্যালবাম তৈরি:** কভার ইমেজ (`cover` ফাইল) এবং একসাথে ৩০টি ছবি (`images` ফাইল অ্যারে) আপলোড করে অ্যালবাম তৈরি |
| `PATCH`| `/campus/gallery/:id` | Admin | অ্যালবামের শিরোনাম, বিবরণ, ক্যাটাগরি, ইভেন্ট তারিখ বা কভার ইমেজ আপডেট করা |
| `POST` | `/campus/gallery/:id/images` | Admin | **বিদ্যমান অ্যালবামে নতুন ছবি যোগ করা:** মাল্টিপল ইমেজ ফাইল (`images` ফিল্ডে ৩০টি পর্যন্ত) অথবা সরাসরি URL অ্যারে পাঠিয়ে এক্সিস্টিং অ্যালবামে নতুন ছবি যুক্ত করা |
| `DELETE`| `/campus/gallery/:id/images/:imageId` | Admin | **একক ছবি ডিলিট করা:** অ্যালবামের মধ্য থেকে নির্দিষ্ট একটি ছবির `imageId` দিয়ে শুধুমাত্র সেই ছবিটি সফলভাবে রিমুভ করা |
| `DELETE`| `/campus/gallery/:id` | Admin | সম্পূর্ণ অ্যালবামটি সফট-ডিলিট করা |
| `POST` | `/campus/gallery/:id/restore` | Admin | সফট-ডিলিট হওয়া অ্যালবাম পুনরুদ্ধার করা |

### গ. Campus Life & Co-curricular (`/campus/life`)
ক্লাব, বিতর্ক দল, প্রোগ্রামিং সোসাইটি, রোবোটিক্স ক্লাব, খেলাধুলা ও বার্ষিক সাংস্কৃতিক উৎসবের জন্য ডেডিকেটেড এন্ডপয়েন্ট।

| Method | Endpoint | অ্যাক্সেস | বিবরণ |
| :---: | :--- | :---: | :--- |
| `GET` | `/campus/life` | Public | **পাবলিক ক্যাম্পাস লাইফ:** সক্রিয় সকল ক্লাব ও সোসাইটির তালিকা (`?category=CLUB`, `?category=EVENT` ফিল্টারসহ) |
| `GET` | `/campus/life/admin/all` | Admin | ড্রাফটসহ সকল ক্যাম্পাস লাইফ আইটেম দেখা |
| `GET` | `/campus/life/:id` | Public | নির্দিষ্ট কোনো ক্লাবের বিস্তারিত তথ্য, কার্যক্রমের তালিকা ও যোগাযোগের ইমেইল দেখা |
| `POST` | `/campus/life` | Admin | **নতুন ক্লাব/ইভেন্ট যুক্ত করা:** ইমেজ ফাইল আপলোড (`image` ফিল্ডে) সহ ক্লাবের নাম, কার্যক্রম ও যোগাযোগের তথ্য যোগ |
| `PATCH`| `/campus/life/:id` | Admin | ক্লাবের তথ্য, ছবি বা কার্যক্রমের তালিকা আপডেট করা |
| `DELETE`| `/campus/life/:id` | Admin | ক্যাম্পাস লাইফ আইটেম সফট-ডিলিট করা |
| `POST` | `/campus/life/:id/restore` | Admin | সফট-ডিলিট করা আইটেম পুনরুদ্ধার করা |


