import { expect, test } from 'vitest'
import { detectVendor, vendorKind } from '../src/vendors'

test.each([
  ['Stripe', 'payments'], ['Resend', 'messages'], ['Twilio', 'messages'], ['Clerk', 'login'],
  ['Supabase', 'database'], ['Firebase', 'database'], ['MongoDB', 'database'], ['Neon', 'database'],
  ['AWS', 'cloud'], ['Google Cloud', 'cloud'], ['OpenAI', 'ai'], ['Anthropic', 'ai'], ['Vercel', 'hosting'], ['GitHub', 'code'],
  ['Linear', 'other'], ['Slack', 'other'], ['Unknown Co', 'other'],
])('%s is %s', (name, kind) => expect(vendorKind(name)).toBe(kind))

test.each([
  ['@aws-sdk/client-s3', 'AWS'], ['awsClient', 'AWS'], ['boto3', 'AWS'], ['@google-cloud/storage', 'Google Cloud'], ['google-cloud-run', 'Google Cloud'],
  ['draws', undefined], ['laws-of-motion', undefined],
])('%s reads as %s', (text, vendor) => expect(detectVendor(text)).toBe(vendor))
