(source_file) @local.scope
(slide_section) @local.scope
(statement_group) @local.scope

; let and var bindings as well as destructuring in for loops
(identifier_pattern) @local.definition

(mesh_binding
  name: (identifier) @local.definition)

(param_binding
  name: (identifier) @local.definition)

(lambda
  arguments: (argument
    name: (identifier) @local.definition))

(expression
  (identifier) @local.reference)
