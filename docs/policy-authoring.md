# Writing and reviewing a policy release

1. **Research.** Read the institution's own public page or circular. Record in `policies/sources/registry.json` what was read, when, and whether it was complete. If a page cannot be read, record it as inaccessible with no check date. Never invent a citation, a date or a reviewer.
2. **Draft.** Add institutions, citations, documents, forms and rules to a builder in `policies/tools/` and run it. Write explanations in your own words. Quote a passage only when reproduction is allowed. Put open questions in `research_notes`.
3. **Validate.** `python -m viraasat.cli check-policies`. The validator refuses unknown predicates, undeclared details, uncited figures, checked citations without dates, fictional names in real releases and real names in sample releases.
4. **Submit.** An editor uploads the release in the review console and moves it to `review`.
5. **Approve.** A different person with the reviewer role approves it after running the invented test cases in the console. The author cannot approve their own release, and no automated job can approve anything.
6. **Watch.** The source monitor flags changed or failed sources. A reviewer can suspend a release, which turns its procedures back into questions, and roll back to the earlier version. Families see the original plan beside the new one when a release changes.

Thresholds and amounts belong in `figures` with citations, never in translations or code.
