# Connect Mawid to WhatsApp

The same agent answers on WhatsApp through Meta's **WhatsApp Cloud API**. A free test number is enough for a demo: it can write to up to 5 phone numbers that you register, with no review by Meta.

> Meta renames its menus often. If a label differs, look for the closest one, or see the official [Get started guide](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started).

Mawid must first be online at a public HTTPS address ([DEPLOY.md](DEPLOY.md)). To test from your own computer, use a tunnel: `cloudflared tunnel --url http://127.0.0.1:8078`.

## 1. Create the Meta app
1. Go to [developers.facebook.com](https://developers.facebook.com), log in and register as a developer. Turn on two-step verification if Meta asks for it.
2. **My Apps → Create app**. Choose the WhatsApp use case, and create or pick a business portfolio.
3. Open **WhatsApp → API setup**. Meta creates a test business account and a **test phone number**.

## 2. Get the four values
Put them in `.env` locally, or in the Vercel environment variables. The webhook stays off until all four are set.

| Variable | Where to find it |
|---|---|
| `WHATSAPP_PHONE_NUMBER_ID` | API setup, under the test number. It is an id, not the phone number. |
| `WHATSAPP_TOKEN` | API setup, **Generate access token**. It is temporary: see step 5. |
| `WHATSAPP_APP_SECRET` | **App settings → Basic → App secret**. Used to check that webhooks really come from Meta. |
| `WHATSAPP_VERIFY_TOKEN` | You invent it: any long random text. |

Restart the server, or redeploy. `https://YOUR-SITE/api/health` must show `"whatsapp": true`.

## 3. Register the phones that may write to it
In **API setup**, in the **To** field, choose **Manage phone number list** and add your own number. Confirm it with the code received on WhatsApp. The limit is 5 numbers.

## 4. Connect the webhook
1. **WhatsApp → Configuration → Webhook → Edit**.
2. Callback URL: `https://YOUR-SITE/webhooks/whatsapp`. Verify token: your `WHATSAPP_VERIFY_TOKEN`.
3. **Verify and save**, then subscribe to the **messages** field.
4. From a registered phone, write "n7eb détartrage ghodwa" to the test number. The reply arrives in a few seconds and the booking appears in the dashboard with the WhatsApp channel.

## 5. Use a permanent token
1. In [Business settings](https://business.facebook.com/settings) open **Users → System users** and add one with the admin role.
2. **Assign assets**: your app and the WhatsApp account, with full control.
3. **Generate token** for the app, with no expiry and the permissions `whatsapp_business_messaging` and `whatsapp_business_management`.
4. Replace `WHATSAPP_TOKEN` with it and redeploy.

## If it does not work

| Symptom | Cause |
|---|---|
| "The callback URL couldn't be validated" | Wrong verify token, or one of the four variables is missing (the webhook then answers 404) |
| Messages arrive but logs show `status=401` on `/webhooks/whatsapp` | Wrong `WHATSAPP_APP_SECRET` |
| Log line `send refused status=401` | The token has expired: do step 5 |
| Log line `send refused status=400` | The recipient is not in the list of step 3 |
| The verification works but nothing arrives | The **messages** field is not subscribed |

## What a real clinic needs to go live
1. **Business verification** in Meta Business settings, with the clinic's official documents.
2. **Its own phone number**, one that can receive a code by SMS or call. Check with Meta first if the number is already used in the WhatsApp app.
3. **A display name** approved by Meta.
4. **A payment method.** See Meta's current [pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing).
5. **Message templates.** The agent may answer freely for 24 hours after the patient's last message. After that, only templates approved by Meta can be sent, for example an appointment reminder. Mawid only answers patients, so it doesn't need any today.
6. **`DEMO_MODE=0`**, or bookings would be wiped every night, and a privacy notice for patients. Health-related data has legal requirements: have them checked locally.

## How the code handles it
- `X-Hub-Signature-256` is verified on the raw body, and unsigned calls get a 401.
- Meta can deliver a message more than once. Each message id is stored, so each gets one answer.
- Slots are shown as a numbered list, and the patient replies "2".
- The sender's number is the patient's number. A patient can only see and change their own appointments.
- Photos and voice notes get a polite "text only" reply. There is a limit of 30 messages per 10 minutes per number.
