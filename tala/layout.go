package main

import (
	"context"
	"fmt"
	"math"
	"strconv"

	"github.com/d2lang/d2/d2ast"
	"github.com/d2lang/d2/d2graph"
	"github.com/d2lang/d2/d2layouts/d2talalayout"
	"github.com/d2lang/d2/d2target"
	"github.com/d2lang/d2/lib/geo"
	"github.com/d2lang/d2/lib/label"
)

// Size is the width and height of a box or a label.
type Size struct {
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

// Node is a box to place, inside a group (if any).
type Node struct {
	ID     string `json:"id"`
	Parent string `json:"parent"`
	// Shape is the outline that edges end on, a rectangle when empty.
	Shape string `json:"shape"`
	Size
}

// Group is a box around the nodes and groups in it, with a title at its top. Its size is only used
// when nothing is in it.
type Group struct {
	ID     string `json:"id"`
	Parent string `json:"parent"`
	// Direction is the direction the group's content flows in (if it has its own).
	Direction string `json:"direction"`
	// Title is the size of the title, which nothing in the group or passing through it covers.
	Title Size `json:"title"`
	Size
}

// Edge is a line from one node or group to another.
type Edge struct {
	ID     string `json:"id"`
	Source string `json:"source"`
	Target string `json:"target"`
	// Label is the size of the label on the line (if any).
	Label *Size `json:"label"`
}

// Request is a graph to lay out. A direction is down, up, right or left.
type Request struct {
	Direction string  `json:"direction"`
	Nodes     []Node  `json:"nodes"`
	Groups    []Group `json:"groups"`
	Edges     []Edge  `json:"edges"`
}

// Point is a position in the diagram.
type Point struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// Box is where a node or a group is placed, anchored at its top-left corner.
type Box struct {
	ID string `json:"id"`
	Point
	Size
}

// Route is the line of an edge from its source to its target, and the center of its label (if
// any).
type Route struct {
	ID       string  `json:"id"`
	Points   []Point `json:"points"`
	LabelPos *Point  `json:"labelPos"`
}

// Response is a laid out graph, with everything in the order of the request.
type Response struct {
	Nodes  []Box   `json:"nodes"`
	Groups []Box   `json:"groups"`
	Edges  []Route `json:"edges"`
}

// builder makes the graph TALA lays out. TALA reads ids that only differ in case as the same and
// gives some ids a meaning, so every node and group gets a generated id.
type builder struct {
	graph   *d2graph.Graph
	groups  map[string]Group
	objects map[string]*d2graph.Object
	// adding holds the groups being added, so a group inside itself is found.
	adding map[string]bool
}

func (b *builder) add(id string, parent *d2graph.Object, shape string, size Size) *d2graph.Object {
	name := "o" + strconv.Itoa(len(b.objects))
	object := parent.EnsureChild([]d2ast.String{d2ast.FlatUnquotedString(name)})
	object.Label.Value = ""
	object.Shape.Value = shape
	object.Box = geo.NewBox(geo.NewPoint(0, 0), size.Width, size.Height)
	b.objects[id] = object
	return object
}

// group returns the object of a group, and first adds the group and the groups around it when they
// aren't in the graph yet. An empty id is the graph itself.
func (b *builder) group(id string) (*d2graph.Object, error) {
	if id == "" {
		return b.graph.Root, nil
	}
	if object, ok := b.objects[id]; ok {
		return object, nil
	}
	group, ok := b.groups[id]
	if !ok {
		return nil, fmt.Errorf("there is no group %q", id)
	}
	if b.adding[id] {
		return nil, fmt.Errorf("group %q is inside itself", id)
	}
	b.adding[id] = true
	around, err := b.group(group.Parent)
	if err != nil {
		return nil, err
	}
	object := b.add(id, around, d2target.ShapeRectangle, group.Size)
	object.Direction.Value = group.Direction
	if group.Title.Width > 0 {
		object.Label.Value = "title"
		object.LabelDimensions = d2target.TextDimensions{
			Width:  int(math.Ceil(group.Title.Width)),
			Height: int(math.Ceil(group.Title.Height)),
		}
		position := label.InsideTopLeft.String()
		object.LabelPosition = &position
	}
	return object, nil
}

// path returns the ids that lead from the graph to an object.
func path(object *d2graph.Object) []d2ast.String {
	var ids []d2ast.String
	for _, id := range object.AbsIDArray() {
		ids = append(ids, d2ast.FlatUnquotedString(id))
	}
	return ids
}

// layOut lays a graph out with TALA. Every edge flows from its source to its target.
func layOut(ctx context.Context, request Request) (*Response, error) {
	response := &Response{Nodes: []Box{}, Groups: []Box{}, Edges: []Route{}}
	if len(request.Nodes)+len(request.Groups) == 0 {
		return response, nil
	}

	b := builder{
		graph:   d2graph.NewGraph(),
		groups:  map[string]Group{},
		objects: map[string]*d2graph.Object{},
		adding:  map[string]bool{},
	}
	b.graph.Root.Direction.Value = request.Direction
	for _, group := range request.Groups {
		b.groups[group.ID] = group
	}
	for _, group := range request.Groups {
		if _, err := b.group(group.ID); err != nil {
			return nil, err
		}
	}
	for _, node := range request.Nodes {
		if _, ok := b.objects[node.ID]; ok {
			return nil, fmt.Errorf("two nodes or groups have the id %q", node.ID)
		}
		parent, err := b.group(node.Parent)
		if err != nil {
			return nil, err
		}
		shape := node.Shape
		if shape == "" {
			shape = d2target.ShapeRectangle
		}
		b.add(node.ID, parent, shape, node.Size)
	}

	edges := make([]*d2graph.Edge, 0, len(request.Edges))
	for _, edge := range request.Edges {
		source, target := b.objects[edge.Source], b.objects[edge.Target]
		if source == nil || target == nil {
			return nil, fmt.Errorf("edge %q has no source or no target", edge.ID)
		}
		added, err := b.graph.Root.Connect(path(source), path(target), false, true, "")
		if err != nil {
			return nil, err
		}
		if edge.Label != nil {
			added.Label.Value = "label"
			added.LabelDimensions = d2target.TextDimensions{
				Width:  int(edge.Label.Width),
				Height: int(edge.Label.Height),
			}
		}
		edges = append(edges, added)
	}

	if err := d2talalayout.DefaultLayout(ctx, b.graph); err != nil {
		return nil, err
	}

	for _, node := range request.Nodes {
		response.Nodes = append(response.Nodes, box(node.ID, b.objects[node.ID]))
	}
	for _, group := range request.Groups {
		response.Groups = append(response.Groups, box(group.ID, b.objects[group.ID]))
	}
	for i, edge := range edges {
		id := request.Edges[i].ID
		if len(edge.Route) < 2 {
			return nil, fmt.Errorf("TALA found no route for edge %q", id)
		}
		response.Edges = append(response.Edges, route(id, edge))
	}
	return response, nil
}

func box(id string, object *d2graph.Object) Box {
	return Box{
		ID:    id,
		Point: Point{X: object.TopLeft.X, Y: object.TopLeft.Y},
		Size:  Size{Width: object.Width, Height: object.Height},
	}
}

func route(id string, edge *d2graph.Edge) Route {
	result := Route{ID: id}
	for _, point := range edge.Route {
		result.Points = append(result.Points, Point{X: point.X, Y: point.Y})
	}
	if edge.Label.Value == "" || edge.LabelPosition == nil {
		return result
	}
	connection := d2target.Connection{
		Route:         edge.Route,
		StrokeWidth:   2,
		LabelPosition: *edge.LabelPosition,
	}
	connection.LabelWidth = edge.LabelDimensions.Width
	connection.LabelHeight = edge.LabelDimensions.Height
	if edge.LabelPercentage != nil {
		connection.LabelPercentage = *edge.LabelPercentage
	}
	if corner := connection.GetLabelTopLeft(); corner != nil {
		result.LabelPos = &Point{
			X: corner.X + float64(connection.LabelWidth)/2,
			Y: corner.Y + float64(connection.LabelHeight)/2,
		}
	}
	return result
}
