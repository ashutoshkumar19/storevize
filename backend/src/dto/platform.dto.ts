export interface ToggleFeatureFlagDto {
  enabled: boolean;
}

export interface RequestMetricRecord {
  method: string;
  routeGroup: string;
  statusCode: number;
  durationMs: number;
}
