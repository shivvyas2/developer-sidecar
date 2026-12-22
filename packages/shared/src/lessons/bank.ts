import type { Lesson } from './lesson'

const good = (text: string, reply: string) => ({ text, verdict: 'good' as const, reply })
const fair = (text: string, reply: string) => ({ text, verdict: 'fair' as const, reply })
const wrong = (text: string, reply: string) => ({ text, verdict: 'wrong' as const, reply })

/** The specific ones come first: when several fit a step, the earlier one is asked. */
export const LESSONS: readonly Lesson[] = [
  {
    id: 'drop-column', topic: 'data', when: [{ text: /\bdrop\s+(column|table)\b/i }],
    story: 'Claude is removing something from your database. A shop does this at noon, and the old app is still running for a few minutes. What is the safest order?',
    options: [
      wrong('Remove it, then update the app', 'The old app would ask for data that is gone, and crash for every customer.'),
      good('Update the app, then remove it later', 'Nothing uses it by the time it goes.'),
      fair('Close the shop, then do both', 'Safe, but customers are locked out while you work.'),
    ],
    hint: 'Think about who is still using the old data in those few minutes.',
    idea: 'Stop using it first, remove it second. And take a backup, since a dropped column does not come back.',
  },
  {
    id: 'add-column', topic: 'data', when: [{ text: /\badd\s+column\b/i }],
    story: 'Claude is adding a column to a table. Your shop adds "discount" to orders, and 10,000 old orders never had one. What should they show?',
    options: [
      good('Zero', 'Old orders had no discount, so zero is true, and sums still work.'),
      fair('Leave it blank', 'Honest when you do not know, but every sum and screen must then handle a blank.'),
      wrong('Delete the old orders', 'That throws away real sales to make a column tidy.'),
    ],
    hint: 'What was true for those customers on the day they paid?',
    idea: 'A change to a database has to make sense for the rows already in it, not only the new ones.',
  },
  {
    id: 'index', topic: 'data', when: [{ text: /\bcreate\s+(unique\s+)?index\b|@@index|\bindex\(['"`]/i }],
    story: 'Claude is adding an index, like the one at the back of a book. Finding an order by email gets fast. Why not index every column?',
    options: [
      good('Each one slows down saving', 'Every new row has to update every index too.'),
      wrong('Indexes can lose data', 'An index is only a sorted copy. The rows themselves are safe.'),
      wrong('No reason, index them all', 'Saving would get slower and the database bigger, for searches nobody makes.'),
    ],
    hint: 'If you add a page to a book, what else do you have to update?',
    idea: 'An index trades slower writes and more space for faster reads. Add one for searches you really make.',
  },
  {
    id: 'relations', topic: 'data', when: [{ text: /\breferences\s+["`\w.]+|\bforeign\s+key\b|@relation\(|@(ManyToOne|OneToMany)\b/i }],
    story: 'Claude is linking two tables, such as orders to customers. A customer asks you to delete their account. What happens to their past orders?',
    options: [
      fair('Delete them too', 'Simple and private, but your sales totals change and tax records may be gone.'),
      good('Keep them, without the name', 'You keep the numbers and drop the person.'),
      wrong('Leave them pointing at nobody', 'Screens that look up the customer break, and the link means nothing.'),
    ],
    hint: 'You owe the customer their privacy, and the tax office your sales.',
    idea: 'A link between tables needs a rule for what happens when one side goes. Decide it now, not on the day.',
  },
  {
    id: 'secrets', topic: 'security', when: [{ path: /(^|\/)\.env(\.[\w-]+)?$/ }],
    story: 'Claude is setting up secret keys. A friend wants to run your project, and you put it on GitHub for them. Where do the keys go?',
    options: [
      wrong('In the code, the repo is private', 'Everyone who ever gets access can read them, and git remembers them forever.'),
      good('In a file git ignores', 'They stay on your machine, and your friend uses their own keys.'),
      fair('Send them in a chat message', 'It works, but the message stays there. Separate keys can be cancelled one by one.'),
    ],
    hint: 'Deleting a line later does not remove it from git history.',
    idea: 'Keys live outside the code. If one ever leaks, replace it. Hiding it afterwards is not enough.',
  },
  {
    id: 'passwords', topic: 'security', when: [{ text: /\b(bcrypt|argon2|scrypt|passwordHash|password_hash|PasswordEncoder)\b/ }],
    story: 'Claude is storing passwords. Someone forgets theirs and asks you to tell them what it was. What should your app be able to do?',
    options: [
      wrong('Look it up and email it', 'If you can read it, so can anyone who steals your database.'),
      good('Only let them set a new one', 'You never knew the password, so you cannot leak it.'),
      wrong('Encrypt it so only you can read it', 'Whoever steals the key as well reads every password.'),
    ],
    hint: 'What is the least your app needs to know to check a password?',
    idea: 'Store a one-way hash made by a slow method like bcrypt or argon2, never the password.',
  },
  {
    id: 'webhook', topic: 'design', when: [{ path: /webhook/i }],
    story: 'Claude is writing a webhook, a door other services knock on. Stripe says "order 12 is paid", then sends the same message again. What should you do?',
    options: [
      wrong('Ship the order twice', 'The customer paid once. You just gave one away.'),
      good('Notice it is a repeat and ignore it', 'You remember which messages you have handled.'),
      wrong('Return an error', 'The service thinks you missed it, and sends it a third time.'),
    ],
    hint: 'Networks fail, so careful services repeat themselves. How would you recognise a repeat?',
    idea: 'Doing the same thing twice should have the same result as once. The word for that is idempotent.',
  },
  {
    id: 'payments', topic: 'security', when: [{ path: /(checkout|payment|billing)/i }, { command: /\b(add|install|i)\b.*\bstripe\b/ }],
    story: 'Claude is working on payments. The page sends your server the cart and the total to charge. A curious visitor edits that total to 1 dollar. What should the server do?',
    options: [
      wrong('Charge what the page says', 'Anyone can change what their own browser sends.'),
      good('Work out the total again itself', 'The server knows the real prices, so the edit does nothing.'),
      wrong('Hide the total better on the page', 'Hiding is not checking. It can still be found and changed.'),
    ],
    hint: 'Who controls the browser, you or the visitor?',
    idea: 'Never trust what comes from the browser. Check anything that matters on the server.',
  },
  {
    id: 'cache', topic: 'scale', when: [{ text: /\b(redis|unstable_cache|revalidate|@Cacheable|cache-control|setex)\b/i }],
    story: 'Claude is adding a cache, a copy kept close by so pages load fast. You change a price from 20 to 25. How long may people still see 20?',
    options: [
      good('A minute, but never at checkout', 'Browsing stays fast, and the price that counts is always fresh.'),
      fair('Not at all', 'Always right, but you must clear the copy on every change, and that is easy to miss.'),
      wrong('Until someone complains', 'People would be charged a price they never saw.'),
    ],
    hint: 'Being slightly out of date matters on some pages more than others.',
    idea: 'A cache trades freshness for speed. Decide how old is too old for each thing you store.',
  },
  {
    id: 'queue', topic: 'scale', when: [{ text: /\b(SQS|SendMessageCommand|PubSub|bullmq|KafkaTemplate|RabbitTemplate|SqsClient)\b/ }],
    story: 'Claude is adding a queue, a line where jobs wait their turn. 5,000 people order in one minute and each needs a receipt email. What should the order button wait for?',
    options: [
      wrong('The email to be sent', 'If email is slow, nobody can order.'),
      good('The order to be saved and the job queued', 'The customer moves on, and the emails catch up.'),
      wrong('Nothing at all', 'If saving fails, the customer thinks they ordered and did not.'),
    ],
    hint: 'What must be true before you can honestly say "thank you for your order"?',
    idea: 'Do what the person needs now, queue the rest. A queue can deliver twice, so make each job safe to repeat.',
  },
  {
    id: 'transaction', topic: 'data', when: [{ text: /@Transactional\b|\$transaction\(|\bdb\.transaction\(/ }],
    story: 'Claude is using a transaction. A bank app takes 50 from Ana, then crashes before giving it to Ben. What should the database show?',
    options: [
      wrong('Ana has 50 less', 'The money vanished, and nobody has it.'),
      good('As if nothing happened', 'Both steps count together, or neither does.'),
      wrong('Ben has 50 more', 'He was never paid. The crash came first.'),
    ],
    hint: 'The two steps only make sense as a pair.',
    idea: 'A transaction makes several changes all or nothing. Keep it short, because others may have to wait for it.',
  },
  {
    id: 'bucket', topic: 'cloud', when: [{ text: /\b(aws_s3_bucket|google_storage_bucket|s3\.Bucket|PutObjectCommand)\b/ }, { command: /^(aws\s+s3|gsutil|gcloud\s+storage)\b/ }],
    story: 'Claude is using cloud file storage (S3 on AWS, Cloud Storage on Google). Customers upload photos of their ID. Who should be able to open those files?',
    options: [
      wrong('Anyone with the link, links are hard to guess', 'Links get shared, logged and found. This is how many real leaks happened.'),
      good('Nobody, except by a link that expires', 'Your app checks who is asking, then hands out a short-lived link.'),
      fair('Only your own team', 'Safe, but customers cannot see their own photo without a way through your app.'),
    ],
    hint: 'What if a link ends up in an email that gets forwarded?',
    idea: 'Keep storage private and hand out signed links that expire. AWS and Google Cloud both have them.',
  },
  {
    id: 'permissions', topic: 'cloud', when: [{ text: /\b(aws_iam_\w+|google_project_iam_\w+|PolicyStatement|iam:PassRole)\b/ }, { command: /^(aws\s+iam|gcloud\s+(projects|iam)\b.*(policy|role))/ }],
    story: 'Claude is setting cloud permissions. A small job only needs to read photos from one folder. What access should it get?',
    options: [
      wrong('Full admin, so nothing breaks', 'If that job is hacked, your whole account is too.'),
      good('Read that one folder', 'If it is hacked, the damage stops there.'),
      fair('Read everything', 'It cannot delete, but it could still leak all of your data.'),
    ],
    hint: 'Imagine a stranger takes over the job. What do you want them to find?',
    idea: 'Give each part only what it needs. This is called least privilege, or IAM roles on AWS and Google Cloud.',
  },
  {
    id: 'serverless', topic: 'cloud', when: [{ text: /\b(aws_lambda_function|lambda\.Function|NodejsFunction|google_cloud_run\w*|google_cloudfunctions\w*)\b/ }, { command: /^(gcloud\s+(run|functions)\s+deploy|sam\s+deploy|serverless\s+deploy)/ }],
    story: 'Claude is using serverless code (Lambda on AWS, Cloud Run on Google): it runs only when called. Your app gets 20 visits a day. What is the catch?',
    options: [
      good('The first visit after a quiet spell is slower', 'The code has to wake up. That is a cold start.'),
      wrong('You pay for the quiet hours', 'By default it drops to nothing when idle. An always-on server is what bills all night.'),
      wrong('It stops at 20 visits', 'It starts more copies as visits grow.'),
    ],
    hint: 'What has to happen before sleeping code can answer?',
    idea: 'Serverless suits work that comes and goes. A steady, busy app can be cheaper on a server that is always on.',
  },
  {
    id: 'infra-code', topic: 'cloud', when: [{ path: /\.tf$/ }, { command: /^(terraform\s+apply|cdk\s+deploy)/ }],
    story: 'Claude is describing your cloud setup as code. The plan it prints says "1 to destroy", and it is your database. What do you do?',
    options: [
      wrong('Apply it, the tool knows best', 'It does what the file says, and deletes your customers with it.'),
      good('Stop and find out why', 'A small rename can look like "delete the old one, make a new one".'),
      fair('Take a backup, then apply', 'The backup saves you, but you still lose time and maybe the newest orders.'),
    ],
    hint: 'The tool compares the file with reality. What could make it think the database should go?',
    idea: 'Always read the plan before you apply it, and turn on delete protection for anything holding data.',
  },
  {
    id: 'containers', topic: 'cloud', when: [{ path: /(^|\/)(Dockerfile|docker-compose\.ya?ml)$/ }],
    story: 'Claude is packing your app in a container, a box with everything it needs. Users upload pictures, and the app saves them inside the box. You release a new version. What happens to the pictures?',
    options: [
      good('They are gone', 'A new version is a new box, and the old one is thrown away.'),
      wrong('They move to the new version', 'Nothing copies them. The new box starts out empty.'),
      wrong('Docker backs them up', 'It does not, unless you set up storage outside the box.'),
    ],
    hint: 'A release swaps the whole box, not just the code in it.',
    idea: 'Treat containers as throwaway. Keep files and databases outside, in storage that outlives them.',
  },
  {
    id: 'health-data', topic: 'ethics', when: [{ text: /\b(HealthKit|HKHealthStore|date_?of_?birth|dateOfBirth|birth_?date|diagnosis|medication)\b/i }],
    story: 'Claude is handling personal details such as birthdays or health. A partner offers money for "anonymous" data: birthday, postcode and gender. Is it safe to share?',
    options: [
      wrong('Yes, there are no names', 'Those three together point to one person surprisingly often.'),
      good('No, and maybe we should store less', 'What you never collected cannot leak or be sold.'),
      fair('Only if people clearly agree', 'Consent matters, but it has to be a real choice, not a hidden tick box.'),
    ],
    hint: 'How many people share your exact birthday and your street?',
    idea: 'Removing names does not make data anonymous. Collect only what the app needs, and say why you ask.',
  },
  {
    id: 'scoring-people', topic: 'ethics', when: [{ path: /(scor(e|ing)|eligib|underwrit|risk[-_]?model|credit)/i }],
    story: 'Claude is writing code that scores or approves people. It learned from past loans, and one neighbourhood was mostly refused. What will it do next?',
    options: [
      wrong('Be fair, computers have no opinions', 'It repeats whatever pattern the past decisions had.'),
      good('Refuse that neighbourhood again', 'Old unfairness goes in, new unfairness comes out.'),
      wrong('Fix itself with more data', 'More of the same history teaches the same lesson.'),
    ],
    hint: 'What exactly did it learn from?',
    idea: 'Compare results across groups, tell people why they were refused, and let a person review it.',
  },
  {
    id: 'tracking', topic: 'ethics', when: [{ text: /\b(posthog|mixpanel|amplitude|gtag|fbq|segment\.io)\b/i }, { command: /\b(add|install|i)\b.*\b(posthog|mixpanel|amplitude)/ }],
    story: 'Claude is adding analytics. You want to know why people leave at checkout. What should you record?',
    options: [
      wrong('Everything they type', 'That includes addresses, card numbers and things they deleted.'),
      good('Which step they left at', 'It answers your question and says nothing about the person.'),
      fair('A replay of their screen', 'Very useful, but private fields must be hidden and people should know.'),
    ],
    hint: 'Start with your question. What is the least that answers it?',
    idea: 'Record what answers a question you have, not everything you can. In many places you must ask first.',
  },
  {
    id: 'ai-feature', topic: 'ethics', when: [{ command: /\b(add|install|i)\b.*(openai|@anthropic-ai|langchain|@ai-sdk)/ }, { text: /\b(chat\.completions|messages\.create|generateText)\b/ }],
    story: 'Claude is adding AI to your app. It answers customers, and one day confidently invents a refund policy. Who is responsible?',
    options: [
      wrong('The AI company', 'Customers dealt with you, and it was your page that said it.'),
      good('You are', 'It speaks for your business, so you check what it may say.'),
      wrong('The customer, they should check', 'They had every reason to believe your own website.'),
    ],
    hint: 'Whose name is at the top of the page?',
    idea: 'AI can be wrong and sound sure. Give it your real facts, limit what it can do, and say that it is AI.',
  },
  {
    id: 'keychain', topic: 'phone', when: [{ text: /\b(UserDefaults|AsyncStorage|SecItemAdd|localStorage)\b[\s\S]{0,200}\b(token|password|secret)\b/i }],
    story: 'Claude is saving a login on the device so people stay signed in. Where should that go?',
    options: [
      wrong('With the other settings', 'Settings are stored as plain text, easy to read from a backup or a bad script.'),
      good('In the place made for secrets', 'The Keychain on iPhone, or a protected cookie on the web.'),
      fair('Nowhere, ask every time', 'Safest of all, and people will soon stop using the app.'),
    ],
    hint: 'A login token works like a password. Would you put a password in the settings?',
    idea: 'A login token is a key to the account. Use the Keychain on iPhone and an HttpOnly cookie on the web.',
  },
  {
    id: 'phone-permission', topic: 'phone', when: [{ path: /Info\.plist$/, text: /UsageDescription/ }, { text: /requestWhenInUseAuthorization|requestAuthorization\(/ }],
    story: 'Claude is asking for a phone permission, such as location or notifications. When should the question appear?',
    options: [
      wrong('As soon as the app opens', 'Nobody knows why you want it yet, so most say no, and iOS will not ask again.'),
      good('When they tap something that needs it', 'The reason is right in front of them.'),
      fair('After a screen that explains it', 'That works, if the screen is honest and "not now" is easy.'),
    ],
    hint: 'Would you give your address to a shop before you had looked inside?',
    idea: 'Ask at the moment it helps, say why, and keep the app useful when the answer is no.',
  },
  {
    id: 'screen-freeze', topic: 'phone', when: [{ path: /\.swift$/, text: /\b(@MainActor|URLSession|DispatchQueue|Task\s*\{)/ }],
    story: 'Claude is doing slow work in an iPhone app. A big photo takes 3 seconds to download. What should the screen do meanwhile?',
    options: [
      wrong('Wait, then show the photo', 'The app ignores every tap for 3 seconds and looks broken.'),
      good('Keep working and show a placeholder', 'The download runs in the background, and the photo appears when it is ready.'),
      fair('Show a full-screen spinner', 'Better than freezing, but one photo should not block everything else.'),
    ],
    hint: 'One worker draws the screen and handles taps. What if you send that worker to the shop?',
    idea: 'The main thread draws the screen. Do slow work elsewhere, and come back only to show the result.',
  },
  {
    id: 'layers', topic: 'design', when: [{ path: /(Controller|Service|Repository)\.java$/ }],
    story: 'Claude is splitting Java code into a controller, a service and a repository. The rule "no loans under 18" is needed on the website and in a nightly job. Where does it belong?',
    options: [
      wrong('In the controller', 'The nightly job never goes through the website, so it would skip the rule.'),
      good('In the service', 'Both go through it, so the rule is written once.'),
      fair('In the database', 'A good last guard, but it gives poor messages and is harder to change.'),
    ],
    hint: 'Which layer do both of them pass through?',
    idea: 'Controller takes the request, service holds the rules, repository talks to the database.',
  },
  {
    id: 'api-limits', topic: 'scale', when: [{ path: /(^|\/)api\/.+\.[jt]s$|(^|\/)route\.[jt]s$/ }],
    story: 'Claude is writing an API, the counter where apps ask yours for things. One script asks 10,000 times a minute. What should happen?',
    options: [
      wrong('Answer them all', 'Everyone else waits, and you pay for every answer.'),
      good('Slow that one caller down', 'A limit per caller keeps the counter open for the rest.'),
      wrong('Turn the API off', 'One noisy caller just closed your shop for everyone.'),
    ],
    hint: 'How would a busy shop deal with one customer who keeps ringing the bell?',
    idea: 'This is rate limiting. Set a fair limit per user, and answer "too many requests" beyond it.',
  },
  {
    id: 'deploy', topic: 'shipping', when: [{ command: /^(npx\s+)?(vercel(\s+(deploy|--prod)|$)|netlify\s+deploy|fly\s+deploy|railway\s+up)/ }],
    story: 'Claude is putting your app live. Ten minutes later, sign-in is broken for everyone. What do you do first?',
    options: [
      fair('Find the bug and fix it', 'You will need to, but people stay locked out while you look.'),
      good('Go back to the last version', 'People can sign in again, and you can look for the bug calmly.'),
      wrong('Wait and see', 'Every minute is another customer who cannot get in.'),
    ],
    hint: 'What helps the locked-out people fastest?',
    idea: 'Know how to go back before you go live. This is called a rollback, and most hosts offer one.',
  },
  {
    id: 'force-push', topic: 'shipping', when: [{ command: /^git\s+push\b.*(--force(?!-with-lease)|\s-f\b)/ }],
    story: 'Claude is force-pushing, which replaces the shared history with yours. A teammate pushed an hour ago and you did not fetch it. What happens to their work?',
    options: [
      wrong('It gets merged with yours', 'A merge keeps both. Force means yours replaces theirs.'),
      good('It disappears from the shared copy', 'It is only left on their computer, if they still have it.'),
      wrong('Git refuses', 'A normal push would refuse. Force tells it not to.'),
    ],
    hint: 'What is a normal push protecting you from when it says no?',
    idea: 'Only force-push a branch that is yours alone. "--force-with-lease" stops if someone else has pushed.',
  },
  {
    id: 'packages', topic: 'security', when: [{ command: /^(npm|pnpm|yarn|bun)\s+(i|install|add)\s+(?!-)\S+|^pip3?\s+install\s+(?!-)\S+/ }],
    story: 'Claude is adding a ready-made package. It saves an hour, has 12 downloads a week and was last updated 4 years ago. Would you use it?',
    options: [
      wrong('Yes, code is code', 'It runs with the same access as your own code, and nobody is watching it.'),
      good('Look for a well-kept one first', 'More users and recent fixes mean problems get found.'),
      fair('Write it yourself', 'Good for something small. For payments or passwords, a trusted package is safer.'),
    ],
    hint: 'If it had a security hole, who would fix it?',
    idea: 'Every package is a stranger you let into your house. Fewer and better-kept is safer.',
  },
]
