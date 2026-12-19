# Who can open which page

As of 2026-12-15 (phase 5). A page marked **not built** does not exist yet. The test
`ossg/__tests__/boundary.test.ts` fails when a new page is not listed here.

## Without signing in

```text
Anyone
├── /                                Front page: the four services and the way to sign in
├── /ossg/login                      Sign in
├── /ossg/reset-password             Set or reset a password
├── /ossg/setup                      First-run setup: create the first Super Admin (needs the
│                                    setup token; closed once a Super Admin exists)
├── /verify/[publicId]               Check a signed plan: the page its QR code opens
└── /result/[clearanceId]            A surveyor's Result sheet: the link in the approval email (its ?t= key)
```

## Every officer

Every signed-in officer has these, whatever their roles.

```text
Any officer
├── /ossg                            Services: a card for each service they work in
├── /ossg/register                   Pillar and plan numbers given (read only)
└── /ossg/notifications              Their own notifications
```

An officer with at least one role also has the **Certificate of Deposit** card.
It opens Surfboard's `/surfboard-mda/dashboard`, which has its own sign-in.

## Super Admin

A switch on an officer, not a role. It manages the platform and gives no place in
a service: a Super Admin who also prepares or approves plans needs a role too.

```text
Super Admin
├── (every officer's pages)
└── Administration
    ├── /ossg/admin/officers         Add officers; give roles and areas
    ├── /ossg/admin/areas            Load areas; set abbreviations
    ├── /ossg/admin/signatures       The Surveyor General's signature
    ├── /ossg/admin/clearances       Every direct Clearance, its fee and receipt
    ├── /ossg/admin/settings         Fees, number formats, tolerance, signing
    └── /ossg/admin/audit            Every change, who and when
```

## Each role

Each role adds the pages below to "every officer". An officer with several roles
gets all of theirs.

```text
Regularization
├── Zonal Officer  (own areas)
│   ├── /ossg/regularization               Plans waiting for them, and all plans
│   ├── /ossg/regularization/map           Every plan on a map
│   ├── /ossg/regularization/new           Enter coordinates; numbers are given
│   └── /ossg/regularization/[caseId]      One plan; change its shape, upload files and
│                                          send it on while it is theirs
├── Zonal Survey Officer, ZSO  (own areas)
│   ├── /ossg/regularization               Plans waiting for them, and all plans
│   ├── /ossg/regularization/map           Every plan on a map
│   └── /ossg/regularization/[caseId]      Download, replace files, approve or return
│                                          while it is theirs (the same as the
│                                          Examination Officer, one step earlier)
├── Examination Officer  (own areas)
│   ├── /ossg/regularization               Plans waiting for them, and all plans
│   ├── /ossg/regularization/map           Every plan on a map
│   └── /ossg/regularization/[caseId]      Download, replace files, approve or return
│                                          while it is theirs
└── Surveyor General
    ├── /ossg/regularization               Plans waiting for them, and all plans
    ├── /ossg/regularization/map           Every plan on a map
    └── /ossg/regularization/[caseId]      Download; sign or return while it is theirs

Clearance map only
└── Surveyor General
    └── /ossg/clearance-applications/map          Every application on a map, with no link into
                                               the applications (the map viewer, map-viewer.md)

Clearance
├── Clearance Charting Officer
│   ├── /ossg/clearance-applications              Applications from Surfboard, by state of play
│   ├── /ossg/clearance-applications/map          Every application on a map
│   └── /ossg/clearance-applications/[applicationId]   Plans and files; approve charting
│                                                   first, or raise a query
└── Clearance Officer
    ├── /ossg/clearance-applications              Applications from Surfboard, by state of play
    ├── /ossg/clearance-applications/map          Every application on a map
    ├── /ossg/clearance-applications/[applicationId]   Approve after charting and give
    │                                               the numbers, or raise a query
    └── with "direct route" switched on (may also approve without charting)
        ├── /ossg/clearance                        Own drafts, and approved ones
        ├── /ossg/clearance/new                    Start with the surveyor
        ├── /ossg/clearance/[clearanceId]          Receipt, plans, files; approve own draft
        └── /ossg/clearance/[clearanceId]/result   The printable result sheet

Surveyor (Surfboard sign-in, not OSSG; these pages are in Surfboard, which calls OSSG for them)
├── /surfboard/dashboard/clearance                 Their applications
├── /surfboard/dashboard/clearance/new             Choose plans, see the fee, pay, submit
└── /surfboard/dashboard/clearance/[applicationId] One application; answer a query

Revocation
├── Revocation Officer 1  (own areas)
│   ├── /ossg/revocation                       Plans waiting for them, and all plans
│   ├── /ossg/revocation/map                   Every plan on a map
│   ├── /ossg/revocation/new                   The pillar table and the plan
│   └── /ossg/revocation/[caseId]              One plan; change its table and number,
│                                              upload files and send it on while theirs
├── Revocation Officer 2  (own areas)
│   ├── /ossg/revocation                       Plans waiting for them, and all plans
│   ├── /ossg/revocation/map                   Every plan on a map
│   └── /ossg/revocation/[caseId]              Download; approve or return while theirs
├── Director Cadastral
│   ├── /ossg/revocation                       Plans waiting for them, and all plans
│   ├── /ossg/revocation/map                   Every plan on a map
│   └── /ossg/revocation/[caseId]              Download; approve or return while theirs
└── Surveyor General
    ├── /ossg/revocation                       Plans waiting for them, and all plans
    ├── /ossg/revocation/map                   Every plan on a map
    └── /ossg/revocation/[caseId]              Download; sign or return while theirs
```

## How access is enforced

- The menu and the search show only the pages an officer has.
- The **server** decides. Every call checks the session, that the officer is
  still active, their role and, for acting on a plan, their area. Typing a page's
  address without the right shows no data, and any action is refused.
- "Own areas": the officer assigned to the narrowest area around a plan (ward,
  then LCDA, LGA, state) is the one who may act on it. Every officer of a
  service can read every plan of that service, and none of the other's.
- A direct Clearance draft is seen only by the officer who started it. The Super
  Admin reads approved ones and their receipts.
- An application from Surfboard is read by every Clearance Charting and Clearance
  Officer and the Super Admin; only the Super Admin can close one. A surveyor
  reads only their own. The Surveyor General sees them on the Clearance map only,
  without the link into an application. Approved direct Clearances are drawn on
  that map too, but only for those who may read them (a direct-route Clearance
  Officer and the Super Admin), each with a link to the Clearance.
