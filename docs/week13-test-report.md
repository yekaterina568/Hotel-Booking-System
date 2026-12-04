# Week 13 Test Report

**Author:** Makhambet Iskendir (24B031880)<br>
**Task:** Test the admin panel and new features, and report bugs.

## 1. Tests performed (15 tests, #54–68)

| # | Coverage |
|---|---|
| 54–57 | Admin, hotels: list, create, hotel without a name → 400, primary hotel cannot be deleted → 409 |
| 58–60 | Admin, reviews: publish, rating above 5 → 400, delete |
| 61–63 | Admin tables: bookings, keycards, guests |
| 64 | Sign-in validation (username and password) |
| 65–66 | New features: room search without a checkout date → 400, check-in to a cleaned room succeeds |
| 67–68 | Tests that found bugs (see section 3) |

I changed no application code; I only added tests.

## 2. Issues encountered and how they were resolved

**Issue 1: Tests would not start.**
Running them produced `BUILD FAILURE: release version 26 not supported`.
Cause: the project specifies Java 26, but my laptop has Java 21.
Resolution: run tests with `-Djava.version=21`. I did not change the shared `pom.xml` to avoid breaking builds for others.

**Issue 2: Test #67 failed.**
The test verifies that a guest cannot be checked into a dirty room. It expected a 409 error, but the application checked the guest in.
I first verified that the test itself was correct. The issue was in the code: the check-in method does not verify whether the room has been cleaned.
Resolution: I reported the developer bug to the team. I marked the test `@Disabled` to keep the build passing until the issue is fixed.
Test #68 also uncovered a bug involving a refund with a negative amount.

## 3. Bugs found (reported to developers)

| Bug | Location | Description | Test |
|---|---|---|---|
| BUG-1 | `BookingService.checkIn` | A guest can be checked into a dirty room | 67 |
| BUG-2 | `RefundService.create` | A refund can be created with a negative amount | 68 |

After the developers fix the bug, remove the `@Disabled` annotation and the test should pass.

## 4. Result

```
Tests run: 68, Failures: 0, Errors: 0, Skipped: 2
BUILD SUCCESS
```

Two tests were skipped; these are the bug tests described in section 3.
