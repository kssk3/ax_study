// These endings must immediately follow a value already associated with a memo field.
export const koreanDenialSuffix = /[\t ]*[은는이가]?[\t ]*(?:아니(?:라구요|라고요?|라|고|다|에요|예요|야)|아닙니다|아님|아닌데요?|아닌|아냐|말고)(?=$|[\s.,!?。！？])/u;
export const explicitKoreanDenial = new RegExp("^" + koreanDenialSuffix.source, "u");
