# Database

PostgreSQL, managed with Prisma. The full definition is in [schema.prisma](../server/prisma/schema.prisma); this diagram was generated from it.

Rules that live in the database itself:

- **No overlapping lessons.** Three exclusion constraints on `Booking` refuse a second lesson for the same instructor, vehicle or learner at the same time. Travel time before a home pickup counts for the instructor and vehicle.
- **Ordered times.** A lesson must end after it starts.
- **Each event once.** `WorkflowEvent.idempotencyKey` is unique, so a reminder cannot be queued twice.
- **Money is whole paise,** never decimals.
- **History is kept.** Learners, bookings and payments cannot be deleted while other records depend on them.

```mermaid
erDiagram
  Role ||--o{ User : "role"
  User ||--o{ RefreshSession : "user"
  User ||--o{ PasswordResetToken : "user"
  User ||--o| Learner : "user"
  Enquiry |o--o| Learner : "enquiry"
  User ||--o| Parent : "user"
  Parent ||--o{ ParentLearnerLink : "parent"
  Learner ||--o{ ParentLearnerLink : "learner"
  Course |o--o{ Enquiry : "course"
  User |o--o{ Enquiry : "assignedTo"
  Enquiry ||--o{ EnquiryFollowUp : "enquiry"
  Course ||--o{ CourseModule : "course"
  Enrollment ||--o{ ModuleProgress : "enrollment"
  CourseModule ||--o{ ModuleProgress : "module"
  Course ||--o{ CourseSkill : "course"
  Skill ||--o{ CourseSkill : "skill"
  Learner ||--o{ Enrollment : "learner"
  Course ||--o{ Enrollment : "course"
  Enrollment |o--o| Enrollment : "upgradedFrom"
  Learner ||--o{ EnrollmentDocument : "learner"
  User ||--o| Instructor : "user"
  Instructor ||--o{ InstructorShift : "instructor"
  Instructor ||--o{ InstructorLeave : "instructor"
  Instructor |o--o{ Vehicle : "assignedInstructor"
  Vehicle ||--o{ VehicleDocument : "vehicle"
  Vehicle ||--o{ VehicleMaintenance : "vehicle"
  Vehicle ||--o{ FuelRecord : "vehicle"
  Vehicle ||--o{ TrafficFine : "vehicle"
  Instructor |o--o{ TrafficFine : "instructor"
  Booking |o--o{ TrafficFine : "booking"
  Enrollment ||--o{ Booking : "enrollment"
  Learner ||--o{ Booking : "learner"
  Instructor ||--o{ Booking : "instructor"
  Vehicle ||--o{ Booking : "vehicle"
  Booking ||--o{ BookingHistory : "booking"
  Booking ||--o| LessonRecord : "booking"
  LessonRecord ||--o{ LessonSkill : "lesson"
  Skill ||--o{ LessonSkill : "skill"
  MockTest ||--o{ MockQuestion : "test"
  MockTest ||--o{ MockTestAttempt : "test"
  Learner ||--o{ MockTestAttempt : "learner"
  Learner ||--o| LearnerLicence : "learner"
  LearnerLicence ||--o{ RTOAppointment : "licence"
  Enrollment ||--o{ Charge : "enrollment"
  Invoice |o--o{ Charge : "invoice"
  Enrollment ||--o{ Payment : "enrollment"
  Enrollment ||--o{ Invoice : "enrollment"
  Vehicle |o--o{ Expense : "vehicle"
  Instructor ||--o{ InstructorPayout : "instructor"
  User |o--o{ NotificationLog : "user"
  WorkflowEvent |o--o{ NotificationLog : "event"
  Role {
    String name PK
    String label
    String_list permissions
  }
  User {
    String id PK
    String email UK
    String phone
    String name
    String passwordHash
    String roleName FK
    Boolean isActive
    DateTime lastLoginAt
    DateTime createdAt
    DateTime updatedAt
  }
  RefreshSession {
    String id PK
    String tokenHash UK
    String userId FK
    DateTime expiresAt
    DateTime revokedAt
    DateTime createdAt
  }
  PasswordResetToken {
    String id PK
    String tokenHash UK
    String userId FK
    DateTime expiresAt
    DateTime usedAt
    DateTime createdAt
  }
  Learner {
    String id PK
    String userId FK
    DateTime dateOfBirth
    Gender gender
    String address
    String pickupLocation
    String preferredTime
    Boolean prefersWomanInstructor
    Boolean holdsDrivingLicence
    Boolean contactConsent
    String notes
    String enquiryId FK
    DateTime createdAt
    DateTime updatedAt
  }
  Parent {
    String id PK
    String userId FK
  }
  ParentLearnerLink {
    String parentId FK
    String learnerId FK
    String relationship
    DateTime createdAt
  }
  Enquiry {
    String id PK
    String name
    String phone
    String email
    String courseId FK
    VehicleType vehiclePreference
    Boolean hasLearnerLicence
    String pickupLocation
    String preferredTime
    EnquirySource source
    EnquiryStatus status
    String notes
    Boolean contactConsent
    DateTime trialAt
    DateTime followUpDate
    String assignedToId FK
    DateTime convertedAt
    DateTime createdAt
    DateTime updatedAt
  }
  EnquiryFollowUp {
    String id PK
    String enquiryId FK
    String channel
    String note
    EnquiryStatus fromStatus
    EnquiryStatus toStatus
    String actorName
    DateTime createdAt
  }
  Course {
    String id PK
    String code UK
    String name
    String description
    VehicleType vehicleType
    PricingModel pricingModel
    Int pricePaise
    Int extraLessonPricePaise
    Int lessonCount
    Int lessonMinutes
    Boolean homePickup
    Boolean includesLicenceService
    Boolean requiresLicence
    Boolean isActive
    DateTime createdAt
    DateTime updatedAt
  }
  CourseModule {
    String id PK
    String courseId FK
    ModuleKind kind
    String title
    Int sessions
    Int position
  }
  ModuleProgress {
    String enrollmentId FK
    String moduleId FK
    Int completedSessions
    DateTime updatedAt
  }
  Skill {
    String id PK
    String name UK
  }
  CourseSkill {
    String courseId FK
    String skillId FK
    Int position
  }
  Enrollment {
    String id PK
    String learnerId FK
    String courseId FK
    EnrollmentStatus status
    Int pricePaise
    Int lessonsIncluded
    Int extraLessons
    Int carriedLessons
    Int lessonMinutes
    String upgradedFromId FK
    DateTime startedAt
    DateTime completedAt
    DateTime createdAt
    DateTime updatedAt
  }
  EnrollmentDocument {
    String id PK
    String learnerId FK
    DocumentType type
    DocumentStatus status
    String fileName
    String mimeType
    Int sizeBytes
    String provider
    String storageKey
    String reviewNote
    String uploadedById
    DateTime createdAt
  }
  Instructor {
    String id PK
    String userId FK
    Gender gender
    String licenceNumber UK
    VehicleType_list teaches
    Int ratePerLessonPaise
    DateTime joinedOn
    DateTime createdAt
  }
  InstructorShift {
    String id PK
    String instructorId FK
    Int weekday
    Int startMinute
    Int endMinute
  }
  InstructorLeave {
    String id PK
    String instructorId FK
    DateTime startAt
    DateTime endAt
    String reason
    LeaveStatus status
    DateTime createdAt
  }
  Vehicle {
    String id PK
    String registrationNumber UK
    VehicleType type
    String model
    VehicleStatus status
    Boolean isDualControl
    Int odometerKm
    DateTime nextServiceDate
    DateTime insuranceExpiry
    DateTime pollutionExpiry
    DateTime fitnessExpiry
    String assignedInstructorId FK
    DateTime createdAt
    DateTime updatedAt
  }
  VehicleDocument {
    String id PK
    String vehicleId FK
    VehicleDocumentType type
    String number
    String provider
    DateTime issueDate
    DateTime expiryDate
    DateTime createdAt
  }
  VehicleMaintenance {
    String id PK
    String vehicleId FK
    MaintenanceKind kind
    MaintenanceStatus status
    String description
    DateTime startAt
    DateTime endAt
    Int costPaise
    String reportedById
    DateTime createdAt
  }
  FuelRecord {
    String id PK
    String vehicleId FK
    DateTime filledAt
    Int millilitres
    Int amountPaise
    Int odometerKm
    DateTime createdAt
  }
  TrafficFine {
    String id PK
    String vehicleId FK
    String challanNumber UK
    String offence
    DateTime occurredAt
    Int amountPaise
    Boolean isPaid
    String instructorId FK
    String bookingId FK
    String evidenceNote
    DateTime createdAt
  }
  Booking {
    String id PK
    String enrollmentId FK
    String learnerId FK
    String instructorId FK
    String vehicleId FK
    DateTime startAt
    DateTime endAt
    DateTime blockStartAt
    BookingStatus status
    Boolean countsAsUsed
    String pickupLocation
    DateTime cancelledAt
    String cancelReason
    String cancelledById
    String createdById
    DateTime createdAt
    DateTime updatedAt
  }
  BookingHistory {
    String id PK
    String bookingId FK
    BookingChange change
    Json before
    Json after
    String reason
    String actorName
    DateTime createdAt
  }
  LessonRecord {
    String id PK
    String bookingId FK
    String summary
    Int rating
    String strengths
    String improvements
    String recommendations
    String nextFocus
    String handoverNote
    DateTime createdAt
  }
  LessonSkill {
    String lessonId FK
    String skillId FK
    Int score
  }
  MockTest {
    String id PK
    String title UK
    String description
    Int passPercent
    Int minutes
    Boolean isActive
  }
  MockQuestion {
    String id PK
    String testId FK
    String prompt
    String_list options
    Int correctIndex
    String explanation
    Int position
  }
  MockTestAttempt {
    String id PK
    String testId FK
    String learnerId FK
    Json answers
    Int correct
    Int total
    Int percent
    Boolean passed
    DateTime createdAt
  }
  LearnerLicence {
    String id PK
    String learnerId FK
    String number UK
    DateTime issueDate
    DateTime expiryDate
    LicenceStatus status
    DateTime createdAt
    DateTime updatedAt
  }
  RTOAppointment {
    String id PK
    String licenceId FK
    DateTime appointmentAt
    String rtoOffice
    AppointmentStatus status
    String confirmationRef
    Int attemptNumber
    TestResult result
    String resultNote
    Int recommendedExtraLessons
    DateTime createdAt
    DateTime updatedAt
  }
  Charge {
    String id PK
    String enrollmentId FK
    ChargeCategory category
    String description
    Int quantity
    Int unitPaise
    Int amountPaise
    String invoiceId FK
    String createdById
    DateTime createdAt
  }
  Payment {
    String id PK
    String enrollmentId FK
    PaymentKind kind
    Int amountPaise
    String method
    String reference UK
    String note
    DateTime paidAt
    String receivedById
    DateTime createdAt
  }
  Invoice {
    String id PK
    String number UK
    String enrollmentId FK
    String billToName
    String gstin
    Int taxRateBps
    Int schoolPaise
    Int taxPaise
    Int governmentPaise
    Int totalPaise
    DateTime issuedAt
  }
  Expense {
    String id PK
    ExpenseCategory category
    String description
    Int amountPaise
    DateTime spentAt
    String vehicleId FK
    String sourceKey UK
    String createdById
    DateTime createdAt
  }
  InstructorPayout {
    String id PK
    String instructorId FK
    DateTime periodStart
    DateTime periodEnd
    Int lessonCount
    Int ratePaise
    Int amountPaise
    PayoutStatus status
    DateTime paidAt
    DateTime createdAt
  }
  NotificationLog {
    String id PK
    String userId FK
    String eventId FK
    String channel
    String recipient
    String title
    String body
    String status
    DateTime readAt
    DateTime createdAt
  }
  WorkflowEvent {
    String id PK
    String type
    String idempotencyKey UK
    Json payload
    WorkflowStatus status
    Int attempts
    DateTime nextAttemptAt
    DateTime expiresAt
    String lastError
    Json response
    DateTime deliveredAt
    DateTime createdAt
    DateTime updatedAt
  }
  AuditLog {
    String id PK
    String actorId
    String actorName
    String action
    String entity
    String entityId
    Json detail
    String ip
    DateTime createdAt
  }
  SystemSetting {
    String key PK
    Json value
    DateTime updatedAt
  }
```
