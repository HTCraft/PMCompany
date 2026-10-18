export interface AdUser {
  username: string;      // sAMAccountName
  email: string;         // userPrincipalName или mail
  firstName?: string;
  lastName?: string;
  displayName?: string;
  groups?: string[];     // CN групп AD (на будущее — для маппинга на роли)
}