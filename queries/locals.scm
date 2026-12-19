[
  (source_file)
  (statement_group)
] @local.scope

; let and var bindings as well as destructuring in for loops
(identifier_pattern) @local.definition

(mesh_binding
  name: (identifier) @local.definition)

(param_binding
  name: (identifier) @local.definition)

(lambda
  arguments: (argument_list
    (argument
      name: (identifier) @local.definition)))

; Note: This also matches mesh_binding names that are definitions, not just references
(identifier) @local.reference