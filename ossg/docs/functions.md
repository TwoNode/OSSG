# OSSG functions

## `domain/` (no database, safe in the browser)

| File                    | Exports                                                                                                                                                                | Does                                                                                                |
| :---------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
| `config.ts`             | `OSSG_CONFIG`                                                                                                                                                          | Paths, name, logo, colours, home state                                                              |
| `setup.ts`              | `setupSchema`, `MIN_SETUP_TOKEN_LENGTH`, `MIN_PASSWORD_LENGTH`, types `SetupInput`, `SetupStatus`                                                                      | What the first-run setup page sends and may be told                                                 |
| `roles.ts`              | `OSSG_ROLES`, `OSSG_ROLE_LABELS`, `AREA_ROLES`, `OSSG_SERVICES`                                                                                                        | Roles and which service each opens                                                                  |
| `fees.ts`               | `billableArea`, `feeForArea`, `findBandProblem`, `parseFeeCsv`                                                                                                         | Fee for an area; checks and reads a fee table                                                       |
| `areas.ts`              | `areasFromRows`, `areaPath`, `AREA_LEVELS`                                                                                                                             | Builds the area tree from boundary rows                                                             |
| `settings.ts`           | `OSSG_SETTINGS`, `isOssgSettingKey`                                                                                                                                    | Each setting's rules and starting value                                                             |
| `officers.ts`           | types `OfficerView`, `Me`                                                                                                                                              | Shapes the screens receive                                                                          |
| `numbering.ts`          | `pillarLabel`, `planNumberText`, `SERIES_OF_FORMAT`                                                                                                                    | How pillar and plan numbers are written                                                             |
| `matching.ts`           | `matchCorners`, `withinTolerance`, `openRing`                                                                                                                          | Which corners are already numbered                                                                  |
| `register.ts`           | types `RegisterSummary`, `PillarRow`, `PlanNumberRow`                                                                                                                  | Shapes the Register screen receives                                                                 |
| `geometry.ts`           | `parseCoordinates`, `ringProblems`, `ringArea`                                                                                                                         | Reads and checks a parcel                                                                           |
| `cases.ts`              | stages, `responsibleOfficer`, view types                                                                                                                               | Who may act on a plan                                                                               |
| `documents.ts`          | `DOCUMENT_RULES`, `RECEIPT_RULE`, `ruleProblem`, `ruleMatches`                                                                                                         | Which files are taken                                                                               |
| `planName.ts`           | `nameFromDrawingText`, `titleBlockFromLayout`, `NAME_NOT_READ`, type `DrawingItem`                                                                                     | The owners' names and the plan number a drawing's title block carries (by wording or by position)   |
| `verification.ts`       | `hasReadableText`, `missingNumbers`, `prefixNotes`                                                                                                                     | Reading a drawing's numbers, and the note that short pillar numbers are prefixed                    |
| `clearance.ts`          | `mayClearDirectly`, `missingForApproval`, view types                                                                                                                   | The direct Clearance's rules                                                                        |
| `linkBack.ts`           | `normalizePlanNumber`, `surconKey`, `notLinked`, `LINK_MESSAGES`                                                                                                       | Rules and messages of link-back                                                                     |
| `surfboardClearance.ts` | `planProblems`, `layoutProblems`, `applicationFees`, `topUpDue`, `approvalRefusal`, `lockRefuses`, `submissionBlockers`, `mayReviewApplications`, `maySeeClearanceMap` | Rules of a Clearance applied for through Surfboard; who works the applications and who sees the map |
| `mapView.ts`            | `BASEMAPS`, `DEFAULT_BASEMAP`, `planMatches`, `placeSearchUrl`, `placesFrom`                                                                                           | The map viewer's basemaps and searches                                                              |
| `shapeCheck.ts`         | `polygonVertices`, `shapeProblem`, `pillarCoordinates`                                                                                                                 | Checks coordinates against a plan's shape                                                           |
| `applicationViews.ts`   | view types, `applicationStage`                                                                                                                                         | What the application screens receive                                                                |
| `revocation.ts`         | `parsePillarTable`, `pillarFlags`, `labelKey`                                                                                                                          | Revocation’s offline pillar table                                                                   |
| `signing.ts`            | `placeOnPage`, `placeSignatureText`, `signatureRegion`, `signatureLines`, `signedDateText`, `renderScale`, `imageKind`                                                 | Where the code, the signature and the writing under it go                                           |
| `returnPath.ts`         | `loginUrlFor`, `RETURN_PARAM`                                                                                                                                          | Where signing in brings an officer back to                                                          |
| `states.ts`             | `NIGERIAN_STATES`, `findState`, `parseOnboarded`                                                                                                                       | The valid states, and the ones taken on                                                             |
| `frontDoor.ts`          | `routeHost`, `isAsset`, `STATE_COOKIE`                                                                                                                                 | Which address does what (used by `proxy.ts`)                                                        |
| `imagePdf.ts`           | `jpegPdf`                                                                                                                                                              | A one-page PDF of a picture                                                                         |
| `notifications.ts`      | `accessMessages`, `areaMessages`, `settingMessage`                                                                                                                     | Who is told what, in which words                                                                    |

## `server/`

| File                               | Exports                                                                                                             | Does                                             |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------- |
| `withOssg.ts`                      | `withOssg`, `ok`, `OssgActor`                                                                                       | Session, active officer, permission, same-origin |
| `accountStore.ts`                  | `ossgAccounts`                                                                                                      | Officer records for the host's sign-in           |
| `invites.ts`                       | `createSetPasswordLink`                                                                                             | Single-use 72-hour link                          |
| `setupToken.ts`                    | `configuredSetupToken`, `isSetupToken`                                                                              | Reads SETUP_TOKEN; compares a guess              |
| `services/setupService.ts`         | `setupIsOpen`, `createFirstSuperAdmin`                                                                              | The first Super Admin, once                      |
| `api/setup.ts`                     | `GET`, `POST`                                                                                                       | The setup page's calls (no sign-in; token)       |
| `inviteEmail.ts`                   | `sendInviteEmail`                                                                                                   | The new-officer email                            |
| `services/officerService.ts`       | `listOfficers`, `createOfficer`, `updateOfficer`, `setOfficerAreas`, `resendInvite`                                 | Officers, roles, areas                           |
| `services/areaService.ts`          | `syncAreas`, `listAreas`, `setAbbreviation`                                                                         | Areas and abbreviations                          |
| `services/settingsService.ts`      | `getSetting`, `getAllSettings`, `updateSetting`, `getSettingHistory`, `getReadiness`                                | Versioned settings                               |
| `services/auditService.ts`         | `writeAudit`, `listAudit`                                                                                           | The audit log                                    |
| `services/registerService.ts`      | `numberingTransaction`, `numberCorners`, `findNearbyPillars`, `AmbiguousCornersError`                               | Numbers the corners of a parcel                  |
| `services/planNumberService.ts`    | `issuePlanNumber`                                                                                                   | One official plan number per parcel              |
| `services/counters.ts`             | `lockRegister`, `nextCounter`, `saveCounter`, `assertStartsNotIssued`, `findHomeState`                              | Keeps numbers unique                             |
| `services/registerViews.ts`        | `registerSummary`, `listPillars`, `listPlanNumbers`                                                                 | What the Register screen reads                   |
| `services/caseService.ts`          | `previewCase`, `createCase`, `changeCoordinates`, `listCases`, `getCase`                                            | Plans of both services                           |
| `services/planName.ts`             | `readTitleBlock`, `readNameOnPlan`, `changeNameOnPlan`                                                              | A plan's name, read from its PDF (both services) |
| `services/revocationService.ts`    | `previewTable`, `createRevocation`, `changeTable`, `changePlanNumber`, `readPlanNumber`, `flagsFor`                 | Revocation Officer 1’s plan                      |
| `services/caseRules.ts`            | `holds`, `findCase`, `findForUpload`                                                                                | Who may act on a plan now                        |
| `services/uploads.ts`              | `openUpload`, `takeUpload`                                                                                          | Taking and checking a file from the browser      |
| `services/parcels.ts`              | `readCorners`, `locate`, `pathOf`, `matchPreview`                                                                   | From typed coordinates to a parcel               |
| `services/clearanceService.ts`     | `createClearance`, `addPlan`, `getClearance`, `lookupSurveyor`, `clearanceReport`                                   | A direct Clearance                               |
| `services/clearanceFileService.ts` | `startClearanceUpload`, `finishClearanceUpload`, `clearanceFileLink`                                                | Its drawings and receipt                         |
| `services/clearanceApproval.ts`    | `approveClearance`                                                                                                  | Every number at once                             |
| `services/clearanceAccess.ts`      | `mustClearDirectly`, `findDraft`, `findReadable`                                                                    | Who may read and change one                      |
| `services/applicationEvaluate.ts`  | `evaluateApplication`                                                                                               | Checks an application's plans, shapes and fees   |
| `services/linkBackService.ts`      | `linkSurfboardPlan`                                                                                                 | Link-back of a direct Clearance                  |
| `services/applicationService.ts`   | `applyOptions`, `previewApplication`, `submitApplication`, `listMine`, `getMine`, `answerQuery`                     | The surveyor's application                       |
| `services/applicationReview.ts`    | `reviewQueue`, `reviewDetail`, `fileLink`, `approveApplication`, `raiseQuery`, `closeApplication`, `applicationMap` | The officers' side of it                         |
| `services/applicationView.ts`      | `loadApplication`, `buildDetail`, `toRow`                                                                           | An application as the screens see it             |
| `services/planLocks.ts`            | `lockKinds`, `clearanceOfPlans`                                                                                     | What an application does to Surfboard plans      |
| `services/payments.ts`             | `isClearanceRrr`                                                                                                    | A payment spent on a Clearance                   |
| `surveyorRoute.ts`                 | `withSurveyor`                                                                                                      | A route for a signed-in Surfboard surveyor       |
| `applicationEmail.ts`              | `sendApplicationEmail`                                                                                              | Tells the surveyor what was decided              |
| `services/documentService.ts`      | `startUpload`, `finishUpload`, `downloadLink`                                                                       | A plan's files                                   |
| `services/caseVerification.ts`     | `runVerification`, `verifyNewest`, `lastVerification`                                                               | Keeps each check's result                        |
| `services/verificationService.ts`  | `checkDrawing`                                                                                                      | Runs the engine on a PDF                         |
| `services/stageService.ts`         | `submitToExamination`, `approveExamination`, `returnCase`                                                           | Moving a plan between stages                     |
| `services/signingService.ts`       | `signPlan`, `signedLink`, `publicPlan`                                                                              | Signing and what the public sees                 |
| `services/mapService.ts`           | `caseMap`, `parcelOnMap`                                                                                            | Plans as shapes on a map                         |
| `services/signatureService.ts`     | `addSignature`, `retireSignature`, `signatureInUse`                                                                 | The Surveyor General's signatures                |
| `services/caseAccess.ts`           | `officerFor`, `areasOf`                                                                                             | Area assignments                                 |
| `services/notificationService.ts`  | `notify`, `notifySuperAdmins`, `listNotifications`, `markRead`, `markAllRead`                                       | Notifications                                    |
| `api/*.ts`                         | route handlers                                                                                                      | One file per route; see `platform.md`            |

To number a plan (phase 2 onwards), call both inside one
`numberingTransaction` together with the approval, so they succeed or fail as one:
`numberCorners(tx, ...)`, then `issuePlanNumber(tx, ...)`. Use only `tx` inside:
a query on the shared client there can exhaust the connection pool.

To tell an officer about a change (such as a plan waiting for them), call
`notify(tx, actor, officerIds, messages)` in the transaction that makes it.

## `web/`

| File                         | Exports                                                                              | Does                                              |
| :--------------------------- | :----------------------------------------------------------------------------------- | :------------------------------------------------ |
| `apiClient.ts`               | `ossgFetch`, `surveyorFetch`, `errorText`, `OssgApiError`                            | Calls the API, renews a session once              |
| `session.tsx`                | `useMe`                                                                              | The signed-in officer                             |
| `nav.ts`                     | `navPages`                                                                           | The pages in the sidebar and search               |
| `uploadFile.ts`              | `uploadFile`                                                                         | One file, straight to storage                     |
| `signOut.ts`                 | `signOut`                                                                            | Ends the session                                  |
| `useUrlSearch.ts`            | `useUrlSearch`                                                                       | List filters kept in the address                  |
| `useIsDesktop.ts`            | `useIsDesktop`                                                                       | Whether the sidebar can collapse                  |
| `notifications.ts`           | `useNotifications`, `markNotificationsRead`                                          | Keeps the bell and the page in step               |
| `components/`                | `OssgShell`, `PageHeading`, `Notice`, `Panel`, `FileSlot`, `ConfirmButton`           | Frame and shared pieces                           |
| `components/regularization/` | `CoordinatesEditor`, `PlanSketch`, `StageBadge`                                      | Regularization pieces                             |
| `components/revocation/`     | `PillarTableEditor`, `PlanNumberPanel`                                               | Revocation pieces                                 |
| `components/clearance/`      | `SurveyorForm`, `PlanCard`                                                           | Direct Clearance pieces                           |
| `components/application/`    | `ApplicationBody`, `StageBadge`                                                      | Clearance applications pieces                     |
| `components/map/`            | `PlanMap`, `MapSearch`, `BasemapPicker`, `shiftShape`, `planShape`, `ParcelSnapshot` | The map viewer ([`map-viewer.md`](map-viewer.md)) |
| `components/header/`         | `OssgHeader`, `GlobalSearch`, `UserMenu`, `SetupReminder`, `NotificationBell`        | The top bar                                       |
| `screens/`                   | one per page                                                                         | The pages                                         |

## `host/`

Adapters only; see the table in [`../README.md`](../README.md). `pdfLayout.ts` gives
`firstPageLayout`, the text of a drawing's first page with where each piece stands.
