// The card's vocabulary, for people: https://citizens.utopia-world.dev/vocab/ and each term under it
const TERMS: [string, string][] = [
  ['CitizenCardCredential', 'A Utopia Citizen Card.'],
  ['citizen_number', 'The citizen’s number: UT- and 8 digits. It is the same on every card the citizen gets.'],
  ['given_name', 'Given names, as declared.'],
  ['family_name', 'Surname, as declared.'],
  ['birth_date', 'Date of birth, as declared.'],
  ['portrait', 'The card’s photo: a JPEG as a data: URI.'],
  ['issue_date', 'The day the card was issued.'],
  ['expiry_date', 'The last day the card is valid.'],
  ['issuing_authority', 'Utopia Citizenship Office.'],
  ['issuing_country', 'UT, for Utopia.'],
  ['self_declared', 'Always true: the office checks none of the citizen’s details.'],
]

export default async function VocabPage({ params }: { params: Promise<{ term?: string[] }> }) {
  const { term } = await params
  const shown = term ? TERMS.filter(([name]) => name === term.join('/')) : TERMS
  return (
    <div className="narrow">
      <h1>Citizen Card vocabulary</h1>
      <p className="lede">The terms a Citizen Card uses.</p>
      <div className="table-wrap">
        <table>
          <tbody>
            {shown.map(([name, meaning]) => (
              <tr key={name}>
                <td>
                  <code>{name}</code>
                </td>
                <td>{meaning}</td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td>No such term.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p>
        <a href="/contexts/CitizenCard/v1.jsonld">JSON-LD context</a> · <a href="/shapes/CitizenCard/v1-full.ttl">Full shape</a> ·{' '}
        <a href="/shapes/CitizenCard/v1-presentation.ttl">Presentation shape</a> · <a href="/credentials/CitizenCard/v1">Card type</a>
      </p>
    </div>
  )
}
