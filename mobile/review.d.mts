export type Disposition='finding'|'no_finding'|'not_applicable'|'unverified';
export const domains: readonly {id:string;label:string}[];
export const dispositions: readonly Disposition[];
export type ReviewInput={target?:string;scope?:string;owner?:string;domains?:Record<string,{status?:Disposition;note?:string}>};
export function assessReview(input:ReviewInput):{status:'INCOMPLETE'|'READY_FOR_MANUAL_REVIEW';missing:string[];evidence:'UNVERIFIED';authority:'NONE'};
