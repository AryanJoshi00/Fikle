/** The pilot notice (CON-01, CON-02). Shown before onboarding and again in the profile (SET-07). Changing it needs a new CONSENT_VERSION. */
export function ConsentText({ contact }: { contact: string }) {
  return (
    <div className="space-y-5 [&_h2]:text-title [&_h2]:font-semibold">
      <p>Fickle is a small test with 10 people. Please read this before you start.</p>
      <div><h2>What we store</h2><p>Your first name, your food profile, your kitchen, saved recipes, plans and shopping lists, your ratings, your notes on recipes, any feedback you send, and which recipes you were shown, opened or cooked.</p></div>
      <div><h2>Some of it can be sensitive</h2><p>Diet and allergy answers may reveal health information or religious practice. We use them only to choose recipes for you.</p></div>
      <div><h2>Who can see it</h2><p>Only you and the person running this test, who looks at it to help you and to improve Fickle. Other testers can’t see it. There are no adverts and nothing is sold.</p></div>
      <div><h2>How long we keep it</h2><p>Until 90 days after the test ends, unless you agree to continue. Ask at any time and it will be deleted within 30 days.</p></div>
      <div><h2>Your choices</h2><p>To get a copy of your data or have it deleted, message {contact}. Taking part is up to you, and you can stop at any time.</p></div>
      <div><h2>Food allergies</h2><p>Recipes are checked against their listed ingredients only. Always check product labels and your kitchen for cross-contact.</p></div>
    </div>
  );
}
