export interface Actor {
  organizationId: string;
  clientId: string;
  kind: "machine" | "user";
  resource: string;
  subject?: string;
}
export interface Sql {
  query<T extends Record<string, any> = Record<string, any>>(
    sql: string,
    params?: any[],
  ): Promise<T[]>;
}
