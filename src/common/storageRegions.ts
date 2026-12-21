/**
 * The regions storage forms offer in their region combobox. A combobox, not a
 * select: a region missing here stays typeable, so a new one needs no release.
 * Shared by every form that asks for a region (warehouse storage, Lakekeeper+
 * backup storage), so they offer the same list.
 */

/** AWS S3 regions offered first; any other can be typed. */
export const S3_REGIONS: readonly string[] = [
  'us-east-1',
  'us-east-2',
  'us-west-1',
  'us-west-2',
  'eu-central-1',
  'eu-west-1',
  'eu-west-2',
  'eu-north-1',
  'ap-south-1',
  'ap-southeast-1',
  'ap-southeast-2',
  'ap-northeast-1',
  'sa-east-1',
];

/**
 * STACKIT hosts eu01 in Germany and eu02 in Austria. Object Storage is offered
 * per region and the endpoint follows it.
 */
export const STACKIT_REGIONS: readonly string[] = ['eu01', 'eu02'];
