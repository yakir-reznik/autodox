export const submissionStatuses = [
	"pending",
	"in_progress",
	"submitted",
	"locked",
	"expired",
] as const;

export type SubmissionStatus = (typeof submissionStatuses)[number];

export interface Submission {
	id: number;
	name: string | null;
	token: string;
	formId: number;
	prefillData: Record<string, unknown> | null;
	additionalData: Record<string, unknown> | null;
	externalId: string | null;
	createdByUserId: number | null;
	expiresAt: string;
	status: SubmissionStatus;
	submissionData: Record<string, unknown> | null;
	createdAt: string;
	startedAt: string | null;
	submittedAt: string | null;
	lockedAt: string | null;
	isPublic: boolean;
	isArchived: boolean;
	archivedAt: string | null;
}

export type FormEntrance = {
	id: number;
	sessionToken: string | null;
	formId: number;
	ipAddress: string | null;
	userAgent: string | null;
	referrer: string | null;
	isFormLocked: boolean;
	isNewSession: boolean;
	country: string | null;
	deviceType: FormEntranceDeviceType;
	browserName: string | null;
	osName: string | null;
	metadata: Record<string, unknown>;
	timestamp: string;
	createdAt: string;
};

export type FormEntranceDeviceType = "mobile" | "tablet" | "desktop" | "unknown";

export const statusColors: Record<SubmissionStatus, string> = {
	pending: "bg-gray-100 text-gray-800",
	in_progress: "bg-blue-100 text-blue-800",
	submitted: "bg-green-100 text-green-800",
	locked: "bg-red-100 text-red-800",
	expired: "bg-orange-100 text-orange-800",
};

export const statusLabels: Record<SubmissionStatus, string> = {
	pending: "ממתין",
	in_progress: "בתהליך",
	submitted: "הוגש",
	locked: "נעול",
	expired: "פג תוקף",
};
