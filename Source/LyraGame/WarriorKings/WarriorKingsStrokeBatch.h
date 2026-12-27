// Batches painted strokes into instanced meshes so the slice does not spawn one actor per stroke.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "WarriorKingsStrokeBatch.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInterface;
class UStaticMesh;

UCLASS()
class LYRAGAME_API AWarriorKingsStrokeBatch : public AActor
{
	GENERATED_BODY()

public:
	AWarriorKingsStrokeBatch();

	void AddStroke(UStaticMesh* Mesh, const FTransform& WorldTransform, const FLinearColor& Color);

private:
	UInstancedStaticMeshComponent* FindOrAddGroup(UStaticMesh* Mesh, const FLinearColor& Color);
	static int32 Quantize(const FLinearColor& Color);

	UPROPERTY()
	TMap<int32, TObjectPtr<UInstancedStaticMeshComponent>> Groups;

	UPROPERTY()
	TObjectPtr<UMaterialInterface> BaseMaterial;
};
