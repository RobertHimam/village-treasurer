# One village per installation

The app serves exactly one village. There is no `village_id` anywhere: every table, query and report assumes a single set of books. This buys simple queries, simple permissions and a small footprint for a volunteer treasurer, at the price of a data migration if a second village ever needs the same installation.